import * as THREE from 'three';

/**
 * Rural Georgian vehicles (boxy 4x4 Niva SUV, farm pickup, classic sedan):
 * - 4 parked cars along village yards/1st Street
 * - 3 moving cars cruising gently along the asphalt 1st Street spline,
 *   conforming to terrain slope & yielding smoothly when cyclist is ahead.
 * - Headlights & taillights glow warmly at night!
 */
export function createCarsSystem(scene, terrain, manifest, parkedSpecs = []) {
  const group = new THREE.Group();
  group.name = 'cars';
  scene.add(group);

  const headLightMat = new THREE.MeshStandardMaterial({
    color: '#f2f0d8',
    emissive: new THREE.Color('#fff1c0'),
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: '#7a1f1b',
    emissive: new THREE.Color('#ff3224'),
    emissiveIntensity: 0.0,
    roughness: 0.3,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#263948', roughness: 0.18, metalness: 0.55 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1b1d1f', roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#aeb4ba', roughness: 0.35, metalness: 0.7 });

  function buildVehicle(kind, bodyHex) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.48, metalness: 0.22 });

    if (kind === 0) {
      // Boxy 4x4 SUV (Racha mountain favorite!)
      const lower = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.72, 3.85), bodyMat);
      lower.position.y = 0.68;
      lower.castShadow = true;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.68, 2.25), bodyMat);
      cab.position.set(0, 1.32, 0.35);
      cab.castShadow = true;
      const wind = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.52, 2.02), glassMat);
      wind.position.set(0, 1.32, 0.34);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.07, 1.75), tireMat);
      rack.position.set(0, 1.72, 0.4);
      g.add(lower, cab, wind, rack);
    } else if (kind === 1) {
      // Rural pickup
      const lower = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.68, 4.45), bodyMat);
      lower.position.y = 0.68;
      lower.castShadow = true;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.66, 1.55), bodyMat);
      cab.position.set(0, 1.3, -0.35);
      cab.castShadow = true;
      const wind = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.5, 1.32), glassMat);
      wind.position.set(0, 1.3, -0.35);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.2, 1.85), tireMat);
      bed.position.set(0, 0.98, 1.15);
      g.add(lower, cab, wind, bed);
    } else {
      // Classic village sedan
      const lower = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.58, 4.15), bodyMat);
      lower.position.y = 0.58;
      lower.castShadow = true;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.54, 1.98), bodyMat);
      cab.position.set(0, 1.1, 0.15);
      cab.castShadow = true;
      const wind = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.42, 1.78), glassMat);
      wind.position.set(0, 1.1, 0.15);
      g.add(lower, cab, wind);
    }

    // Headlights (front is -z) and taillights (+z)
    const lGeo = new THREE.BoxGeometry(0.28, 0.14, 0.08);
    for (const sx of [-0.58, 0.58]) {
      const hl = new THREE.Mesh(lGeo, headLightMat);
      hl.position.set(sx, 0.72, kind === 1 ? -2.23 : kind === 0 ? -1.93 : -2.08);
      const tl = new THREE.Mesh(lGeo, tailLightMat);
      tl.position.set(sx, 0.72, kind === 1 ? 2.23 : kind === 0 ? 1.93 : 2.08);
      g.add(hl, tl);
    }

    const wheels = [];
    const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
    wGeo.rotateZ(Math.PI * 0.5);
    const hubGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.24, 8);
    hubGeo.rotateZ(Math.PI * 0.5);
    const zOff = kind === 1 ? 1.42 : 1.24;
    for (const [wx, wz] of [[-0.86, -zOff], [0.86, -zOff], [-0.86, zOff], [0.86, zOff]]) {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.32, wz);
      wg.add(new THREE.Mesh(wGeo, tireMat), new THREE.Mesh(hubGeo, rimMat));
      g.add(wg);
      wheels.push(wg);
    }
    g.userData.wheels = wheels;
    return g;
  }

  function placeOnTerrain(obj, x, z, hdgDeg) {
    const hRad = (hdgDeg * Math.PI) / 180;
    const fx = Math.sin(hRad);
    const fz = -Math.cos(hRad);
    const hBack = terrain.sampleHeight(x - fx * 1.4, z - fz * 1.4);
    const hFront = terrain.sampleHeight(x + fx * 1.4, z + fz * 1.4);
    const y = terrain.sampleHeight(x, z) + 0.16;
    const pitch = Math.atan2(hFront - hBack, 2.8);
    obj.position.set(x, y, z);
    obj.rotation.order = 'YXZ';
    obj.rotation.set(pitch, -hRad, 0);
  }

  // Parked vehicles
  const parkedColors = ['#e5e2d8', '#3c6e47', '#b84b39', '#4a6278'];
  for (let i = 0; i < Math.min(4, parkedSpecs.length); i++) {
    const s = parkedSpecs[i];
    const car = buildVehicle(s.kind % 3, parkedColors[i % parkedColors.length]);
    placeOnTerrain(car, s.x, s.z, s.hdg);
    group.add(car);
  }

  // Moving vehicles along asphalt 1st Street
  const path = manifest.mainRoadPts || [];
  const cumLen = [0];
  for (let i = 1; i < path.length; i++) {
    cumLen.push(cumLen[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  }
  const totalLen = cumLen[cumLen.length - 1] || 0;

  function samplePath(sDist) {
    const d = Math.max(0, Math.min(totalLen, sDist));
    let i = 0;
    while (i < cumLen.length - 2 && cumLen[i + 1] < d) i++;
    const seg = Math.max(0.01, cumLen[i + 1] - cumLen[i]);
    const t = (d - cumLen[i]) / seg;
    const ax = path[i][0], az = path[i][1];
    const bx = path[i + 1][0], bz = path[i + 1][1];
    return {
      x: ax + (bx - ax) * t,
      z: az + (bz - az) * t,
      dx: (bx - ax) / seg,
      dz: (bz - az) / seg,
    };
  }

  const moving = [];
  if (totalLen > 120) {
    const specs = [
      { frac: 0.22, dir: 1, spd: 6.2, kind: 0, color: '#d9d5cb' },
      { frac: 0.58, dir: -1, spd: 5.5, kind: 1, color: '#456b4d' },
      { frac: 0.84, dir: -1, spd: 6.8, kind: 2, color: '#8d3e34' },
    ];
    for (const sp of specs) {
      const mesh = buildVehicle(sp.kind, sp.color);
      group.add(mesh);
      moving.push({ mesh, dist: sp.frac * totalLen, dir: sp.dir, spd: sp.spd });
    }
  }

  function update(dt, playerPos, nightFactor) {
    headLightMat.emissiveIntensity = nightFactor * 2.8;
    tailLightMat.emissiveIntensity = nightFactor * 2.2;
    if (totalLen <= 120) return;

    for (const m of moving) {
      const p = samplePath(m.dist);
      const laneOff = m.dir > 0 ? 1.3 : -1.3;
      const rx = -p.dz;
      const rz = p.dx;
      const cx = p.x + rx * laneOff;
      const cz = p.z + rz * laneOff;

      // Brake gently if cyclist is close ahead
      const distPlayer = Math.hypot(playerPos.x - cx, playerPos.z - cz);
      const speed = distPlayer < 11 ? 0 : m.spd;

      m.dist += m.dir * speed * dt;
      if (m.dist >= totalLen - 8) m.dir = -1;
      if (m.dist <= 8) m.dir = 1;

      const hdg = ((Math.atan2(p.dx * m.dir, -p.dz * m.dir) * 180) / Math.PI + 360) % 360;
      placeOnTerrain(m.mesh, cx, cz, hdg);
      for (const w of m.mesh.userData.wheels) w.rotation.x -= (speed / 0.32) * dt;
    }
  }

  return { update };
}
