import * as THREE from 'three';

/**
 * Stylized strolling Georgian villagers & village dogs along 1st Street shoulders & yards.
 * Terrain-hugging heights with smooth walking gait and tail wag!
 */
export function createPeopleAndDogs(scene, terrain, manifest) {
  const group = new THREE.Group();
  group.name = 'people_and_dogs';
  scene.add(group);

  const skinMat = new THREE.MeshStandardMaterial({ color: '#d6ae8e', roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#2b2420', roughness: 0.9 });

  function makeVillager(jacketHex, pantsHex) {
    const g = new THREE.Group();
    const jacketMat = new THREE.MeshStandardMaterial({ color: jacketHex, roughness: 0.9 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.92 });

    const legGeo = new THREE.CylinderGeometry(0.08, 0.07, 0.78, 7);
    legGeo.translate(0, -0.39, 0);
    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.11, 0.78, 0);
    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.set(0.11, 0.78, 0);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), jacketMat);
    torso.position.y = 1.08;
    torso.castShadow = true;

    const armGeo = new THREE.CylinderGeometry(0.06, 0.055, 0.56, 6);
    armGeo.translate(0, -0.26, 0);
    const armL = new THREE.Mesh(armGeo, jacketMat);
    armL.position.set(-0.27, 1.32, 0);
    const armR = new THREE.Mesh(armGeo, jacketMat);
    armR.position.set(0.27, 1.32, 0);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), skinMat);
    head.position.y = 1.54;
    head.castShadow = true;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    cap.position.y = 1.57;

    g.add(legL, legR, torso, armL, armR, head, cap);
    g.userData = { legL, legR, armL, armR };
    return g;
  }

  function makeDog(furHex) {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: furHex, roughness: 0.95 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.76), furMat);
    body.position.y = 0.44;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.28), furMat);
    head.position.set(0, 0.62, -0.44);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.16), furMat);
    snout.position.set(0, 0.58, -0.62);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), furMat);
    tail.position.set(0, 0.66, 0.42);
    tail.rotation.x = 0.5;
    const legGeo = new THREE.BoxGeometry(0.08, 0.34, 0.08);
    for (const [lx, lz] of [[-0.11, -0.25], [0.11, -0.25], [-0.11, 0.25], [0.11, 0.25]]) {
      const leg = new THREE.Mesh(legGeo, furMat);
      leg.position.set(lx, 0.17, lz);
      g.add(leg);
    }
    g.add(body, head, snout, tail);
    g.userData = { tail };
    return g;
  }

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
    return {
      x: path[i][0] + (path[i + 1][0] - path[i][0]) * t,
      z: path[i][1] + (path[i + 1][1] - path[i][1]) * t,
      dx: (path[i + 1][0] - path[i][0]) / seg,
      dz: (path[i + 1][1] - path[i][1]) / seg,
    };
  }

  const walkers = [];
  const jackets = ['#4f5f4e', '#7a3e38', '#3e4e62', '#8e6d4a', '#5f4d5e', '#495256', '#726a48'];
  const pants = ['#2f3438', '#3a322c', '#29323d'];
  if (totalLen > 120) {
    for (let i = 0; i < 7; i++) {
      const m = makeVillager(jackets[i % jackets.length], pants[i % pants.length]);
      group.add(m);
      walkers.push({
        mesh: m,
        dist: (0.14 + i * 0.11) * totalLen,
        minD: Math.max(10, (0.08 + i * 0.11) * totalLen),
        maxD: Math.min(totalLen - 10, (0.24 + i * 0.11) * totalLen),
        dir: i % 2 === 0 ? 1 : -1,
        side: i % 2 === 0 ? 2.8 : -2.8,
        spd: 1.05 + (i % 3) * 0.22,
        phase: i * 1.4,
      });
    }
  }

  const dogs = [];
  const furs = ['#c49f6e', '#5a4332', '#d2c2a3', '#3b332e'];
  if (totalLen > 120) {
    for (let i = 0; i < 4; i++) {
      const m = makeDog(furs[i % furs.length]);
      group.add(m);
      const baseD = (0.2 + i * 0.18) * totalLen;
      const p = samplePath(baseD);
      dogs.push({
        mesh: m,
        cx: p.x + (i % 2 === 0 ? 4.5 : -4.5),
        cz: p.z,
        phase: i * 1.7,
        radius: 3.5 + (i % 2) * 1.8,
      });
    }
  }

  function update(dt) {
    for (const w of walkers) {
      w.dist += w.dir * w.spd * dt;
      if (w.dist > w.maxD) w.dir = -1;
      if (w.dist < w.minD) w.dir = 1;
      w.phase += dt * w.spd * 4.4;
      const p = samplePath(w.dist);
      const px = p.x - p.dz * w.side;
      const pz = p.z + p.dx * w.side;
      w.mesh.position.set(px, terrain.sampleHeight(px, pz), pz);
      w.mesh.rotation.y = Math.atan2(-p.dx * w.dir, -p.dz * w.dir);
      const sw = Math.sin(w.phase) * 0.45;
      w.mesh.userData.legL.rotation.x = sw;
      w.mesh.userData.legR.rotation.x = -sw;
      w.mesh.userData.armL.rotation.x = -sw * 0.7;
      w.mesh.userData.armR.rotation.x = sw * 0.7;
    }

    for (const d of dogs) {
      d.phase += dt * 0.75;
      const dx = d.cx + Math.cos(d.phase) * d.radius;
      const dz = d.cz + Math.sin(d.phase) * d.radius;
      d.mesh.position.set(dx, terrain.sampleHeight(dx, dz), dz);
      d.mesh.rotation.y = -d.phase;
      d.mesh.userData.tail.rotation.z = Math.sin(d.phase * 14) * 0.35;
    }
  }

  return { update };
}
