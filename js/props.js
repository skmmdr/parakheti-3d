import * as THREE from 'three';

/**
 * Global instanced & merged village props loaded from `site/data/props.json`:
 * - Concrete utility poles + crossarms + streetlamp hoods + emissive bulbs (night glow!) + sagging wires
 * - Rustic wooden yard fences & real OSM metal fences
 * - Haystacks, stacked firewood piles, village benches & trash bins
 * Total draw calls: ~10 for the entire village!
 */
export async function createPropsSystem(scene, terrain, manifest) {
  const data = await fetch('./data/props.json').then((r) => r.json());
  const group = new THREE.Group();
  group.name = 'village_props';

  // Asphalt road clearance list so no long OSM/yard fence crosses 1st Street
  const asphaltSegs = [];
  for (const r of (manifest && manifest.roadsOverview) || []) {
    if (r.surface !== 'asphalt') continue;
    const pts = r.pts || [];
    for (let i = 0; i < pts.length - 1; i++) {
      asphaltSegs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
    }
  }
  const nearAsphalt = (px, pz, tol = 3.2) => {
    for (const [ax, az, bx, bz] of asphaltSegs) {
      const vx = bx - ax, vz = bz - az;
      const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz + 1e-6)));
      if (Math.hypot(px - (ax + vx * t), pz - (az + vz * t)) < tol) return true;
    }
    return false;
  };

  const concreteMat = new THREE.MeshStandardMaterial({ color: '#9c9b94', roughness: 0.94 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#33383d', roughness: 0.55, metalness: 0.65 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7a583b', roughness: 0.95 });
  const hayMat = new THREE.MeshStandardMaterial({ color: '#b79e54', roughness: 0.98 });
  const logMat = new THREE.MeshStandardMaterial({ color: '#6b472d', roughness: 0.96 });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: '#e8e2cc',
    emissive: new THREE.Color('#ffcf78'),
    emissiveIntensity: 0.0,
    roughness: 0.3,
  });

  // 1. Utility poles, crossarms, lamp arms, glowing bulbs, and sagging catenary wires
  const poles = data.poles || [];
  if (poles.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.14, 7.6, 7);
    poleGeo.translate(0, 3.6, 0);
    const poleMesh = new THREE.InstancedMesh(poleGeo, concreteMat, poles.length);

    const armGeo = new THREE.BoxGeometry(1.5, 0.1, 0.1);
    const armMesh = new THREE.InstancedMesh(armGeo, darkMetalMat, poles.length);

    const lampPoles = poles.filter((p) => p.lamp);
    const bulbGeo = new THREE.SphereGeometry(0.18, 8, 6);
    const bulbMesh = lampPoles.length > 0 ? new THREE.InstancedMesh(bulbGeo, lampBulbMat, lampPoles.length) : null;
    const hoodGeo = new THREE.BoxGeometry(1.15, 0.07, 0.22);
    const hoodMesh = lampPoles.length > 0 ? new THREE.InstancedMesh(hoodGeo, darkMetalMat, lampPoles.length) : null;

    const dummy = new THREE.Object3D();
    const wirePos = [];
    let li = 0;

    for (let i = 0; i < poles.length; i++) {
      const p = poles[i];
      const y = terrain.sampleHeight(p.x, p.z) - 0.2;
      dummy.position.set(p.x, y, p.z);
      dummy.rotation.set(0, -p.rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, y + 7.05, p.z);
      dummy.updateMatrix();
      armMesh.setMatrixAt(i, dummy.matrix);

      if (p.lamp && bulbMesh && hoodMesh) {
        // Point lamp arm gently inward toward road
        const hx = p.x - Math.cos(p.rot) * 0.55;
        const hz = p.z - Math.sin(p.rot) * 0.55;
        dummy.position.set(hx, y + 6.45, hz);
        dummy.updateMatrix();
        hoodMesh.setMatrixAt(li, dummy.matrix);
        dummy.position.set(p.x - Math.cos(p.rot) * 0.95, y + 6.32, p.z - Math.sin(p.rot) * 0.95);
        dummy.updateMatrix();
        bulbMesh.setMatrixAt(li, dummy.matrix);
        li++;
      }

      // Connect sagging wires between consecutive poles within 75 m
      if (i > 0) {
        const prev = poles[i - 1];
        const dist = Math.hypot(p.x - prev.x, p.z - prev.z);
        if (dist < 75) {
          const py0 = terrain.sampleHeight(prev.x, prev.z) + 6.85;
          const py1 = y + 7.05;
          const segs = 6;
          for (const off of [-0.55, 0.55]) {
            const ox0 = Math.cos(prev.rot) * off;
            const oz0 = Math.sin(prev.rot) * off;
            const ox1 = Math.cos(p.rot) * off;
            const oz1 = Math.sin(p.rot) * off;
            for (let s = 0; s < segs; s++) {
              const t0 = s / segs;
              const t1 = (s + 1) / segs;
              const sag0 = Math.sin(t0 * Math.PI) * 0.65;
              const sag1 = Math.sin(t1 * Math.PI) * 0.65;
              wirePos.push(
                THREE.MathUtils.lerp(prev.x + ox0, p.x + ox1, t0),
                THREE.MathUtils.lerp(py0, py1, t0) - sag0,
                THREE.MathUtils.lerp(prev.z + oz0, p.z + oz1, t0),
                THREE.MathUtils.lerp(prev.x + ox0, p.x + ox1, t1),
                THREE.MathUtils.lerp(py0, py1, t1) - sag1,
                THREE.MathUtils.lerp(prev.z + oz0, p.z + oz1, t1)
              );
            }
          }
        }
      }
    }
    poleMesh.instanceMatrix.needsUpdate = true;
    armMesh.instanceMatrix.needsUpdate = true;
    poleMesh.castShadow = true;
    group.add(poleMesh, armMesh);
    if (bulbMesh && hoodMesh) {
      bulbMesh.instanceMatrix.needsUpdate = true;
      hoodMesh.instanceMatrix.needsUpdate = true;
      group.add(hoodMesh, bulbMesh);
    }
    if (wirePos.length > 0) {
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.Float32BufferAttribute(wirePos, 3));
      const wires = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#1b1d20' }));
      group.add(wires);
    }
  }

  // 2. Fences (merged rustic wooden rails + posts, plus real OSM metal fence)
  const wFencePos = [];
  const mFencePos = [];
  const pushFenceBox = (arr, x0, y0, z0, x1, y1, z1, thick, h) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.25) return;
    const nx = (-dz / len) * thick * 0.5;
    const nz = (dx / len) * thick * 0.5;
    // Two vertical sides + top
    arr.push(
      x0 - nx, y0, z0 - nz, x1 - nx, y1, z1 - nz, x1 - nx, y1 + h, z1 - nz,
      x0 - nx, y0, z0 - nz, x1 - nx, y1 + h, z1 - nz, x0 - nx, y0 + h, z0 - nz,
      x1 + nx, y0, z1 + nz, x0 + nx, y1, z0 + nz, x0 + nx, y0 + h, z0 + nz,
      x1 + nx, y0, z1 + nz, x0 + nx, y0 + h, z0 + nz, x1 + nx, y1 + h, z1 + nz,
      x0 - nx, y0 + h, z0 - nz, x1 - nx, y1 + h, z1 - nz, x1 + nx, y1 + h, z1 + nz,
      x0 - nx, y0 + h, z0 - nz, x1 + nx, y1 + h, z1 + nz, x0 + nx, y0 + h, z0 + nz
    );
  };

  const postPositions = [];
  for (const f of data.fences || []) {
    const pts = f.pts || [];
    const h = f.height || 1.25;
    const target = f.kind === 'metal' ? mFencePos : wFencePos;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax0, az0] = pts[i];
      const [bx0, bz0] = pts[i + 1];
      const totalLen = Math.hypot(bx0 - ax0, bz0 - az0);
      if (totalLen < 0.25) continue;
      // Subdivide every <= 4.0 m so long OSM fence spans hug curved hillsides cleanly
      const subSteps = Math.max(1, Math.ceil(totalLen / 4.0));
      for (let s = 0; s < subSteps; s++) {
        const t0 = s / subSteps;
        const t1 = (s + 1) / subSteps;
        const ax = ax0 + (bx0 - ax0) * t0;
        const az = az0 + (bz0 - az0) * t0;
        const bx = ax0 + (bx0 - ax0) * t1;
        const bz = az0 + (bz0 - az0) * t1;
        // Skip any sub-span crossing an asphalt road!
        if (nearAsphalt((ax + bx) * 0.5, (az + bz) * 0.5, 3.2)) continue;
        const ay = terrain.sampleHeight(ax, az);
        const by = terrain.sampleHeight(bx, bz);
        if (f.kind === 'metal') {
          pushFenceBox(target, ax, ay + 0.08, az, bx, by + 0.08, bz, 0.04, h - 0.1);
        } else {
          pushFenceBox(target, ax, ay + 0.34, az, bx, by + 0.34, bz, 0.08, 0.12);
          pushFenceBox(target, ax, ay + 0.82, az, bx, by + 0.82, bz, 0.08, 0.12);
        }
        if (s === 0) postPositions.push([ax, az, h + 0.12]);
        postPositions.push([bx, bz, h + 0.12]);
      }
    }
  }

  if (wFencePos.length > 0) {
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(wFencePos, 3));
    fg.computeVertexNormals();
    const fm = new THREE.Mesh(fg, woodMat);
    fm.castShadow = true;
    fm.receiveShadow = true;
    group.add(fm);
  }
  if (mFencePos.length > 0) {
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.Float32BufferAttribute(mFencePos, 3));
    mg.computeVertexNormals();
    group.add(
      new THREE.Mesh(
        mg,
        new THREE.MeshStandardMaterial({ color: '#5c6668', roughness: 0.65, metalness: 0.55, transparent: true, opacity: 0.6 })
      )
    );
  }
  if (postPositions.length > 0) {
    const pGeo = new THREE.BoxGeometry(0.12, 1.0, 0.12);
    pGeo.translate(0, 0.5, 0);
    const pMesh = new THREE.InstancedMesh(pGeo, woodMat, postPositions.length);
    const d = new THREE.Object3D();
    for (let i = 0; i < postPositions.length; i++) {
      const [px, pz, ph] = postPositions[i];
      d.position.set(px, terrain.sampleHeight(px, pz) - 0.1, pz);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, ph + 0.1, 1);
      d.updateMatrix();
      pMesh.setMatrixAt(i, d.matrix);
    }
    pMesh.instanceMatrix.needsUpdate = true;
    group.add(pMesh);
  }

  // 3. Haystacks (traditional conical Georgian თივის ზვინი)
  const haystacks = data.haystacks || [];
  if (haystacks.length > 0) {
    const hGeo = new THREE.ConeGeometry(1.35, 2.35, 9);
    hGeo.translate(0, 1.15, 0);
    const hm = new THREE.InstancedMesh(hGeo, hayMat, haystacks.length);
    const d = new THREE.Object3D();
    for (let i = 0; i < haystacks.length; i++) {
      const [hx, hz, hs] = haystacks[i];
      d.position.set(hx, terrain.sampleHeight(hx, hz) - 0.1, hz);
      d.rotation.set(0, i * 1.1, 0);
      d.scale.set(hs, hs, hs);
      d.updateMatrix();
      hm.setMatrixAt(i, d.matrix);
    }
    hm.instanceMatrix.needsUpdate = true;
    hm.castShadow = true;
    hm.receiveShadow = true;
    group.add(hm);
  }

  // 4. Stacked firewood piles
  const firewood = data.firewood || [];
  if (firewood.length > 0) {
    const fGeo = new THREE.BoxGeometry(2.1, 1.05, 0.72);
    fGeo.translate(0, 0.52, 0);
    const fm = new THREE.InstancedMesh(fGeo, logMat, firewood.length);
    const d = new THREE.Object3D();
    for (let i = 0; i < firewood.length; i++) {
      const [fx, fz, fr] = firewood[i];
      d.position.set(fx, terrain.sampleHeight(fx, fz) - 0.08, fz);
      d.rotation.set(0, fr, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      fm.setMatrixAt(i, d.matrix);
    }
    fm.instanceMatrix.needsUpdate = true;
    fm.castShadow = true;
    group.add(fm);
  }

  // 5. Roadside trash bins (if any)
  const bins = data.bins || [];
  if (bins.length > 0) {
    const bGeo = new THREE.CylinderGeometry(0.24, 0.2, 0.75, 8);
    bGeo.translate(0, 0.37, 0);
    const bm = new THREE.InstancedMesh(bGeo, darkMetalMat, bins.length);
    const d = new THREE.Object3D();
    for (let i = 0; i < bins.length; i++) {
      const [bx, bz] = bins[i];
      d.position.set(bx, terrain.sampleHeight(bx, bz), bz);
      d.updateMatrix();
      bm.setMatrixAt(i, d.matrix);
    }
    bm.instanceMatrix.needsUpdate = true;
    group.add(bm);
  }

  scene.add(group);

  return {
    parkedCars: data.parkedCars || [],
    updateNightGlow(nightFactor) {
      lampBulbMat.emissiveIntensity = nightFactor * 4.2;
    },
  };
}
