import * as THREE from 'three';
import { ll } from '../geo.js';

/**
 * 3. ფარახეთის ცენტრი (Parakheti Center) — 43.33780, 42.54977.
 * Roadside stone-and-timber village bus shelter (გაჩერება), Georgian welcome signboard,
 * wooden bench, noticeboard, and warm village lamp.
 */
export function createCenterSquare(terrain, shared) {
  // Position cleanly off the east shoulder of 1st Street (pad clears asphalt completely)
  const base = ll(43.33780, 42.54977);
  const x = base.x + 28.4;
  const z = base.z - 2.0;
  const y = terrain.sampleHeight(x, z);
  const closeGroup = new THREE.Group();
  const farGroup = new THREE.Group();

  // Base terrace slab seated deep into hillside
  const pad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 6.8), shared.darkStoneMat);
  pad.position.set(0, -1.0, 0);
  pad.receiveShadow = true;
  closeGroup.add(pad);

  // Back stone wall + timber side wings
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.75, 5.2), shared.ashlarMat);
  back.position.set(1.2, 1.45, 0);
  back.castShadow = true;
  closeGroup.add(back);
  for (const sz of [-2.4, 2.4]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.7, 0.18), shared.timberMat);
    post.position.set(-0.9, 1.4, sz);
    post.castShadow = true;
    closeGroup.add(post);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 6.0), shared.roofTileMat);
  roof.position.set(0.2, 2.95, 0);
  roof.rotation.z = -0.14;
  roof.castShadow = true;
  closeGroup.add(roof);

  // Georgian welcome sign mounted above shelter opening
  const signTex = shared.makeSignTexture(['ფარახეთი', 'რაჭა · ზ.დ. 1020 მ'], '#244732', '#f7f3e4');
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.95, 2.6),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7 })
  );
  sign.position.set(-0.98, 2.55, 0);
  closeGroup.add(sign);

  // Bench inside shelter
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 3.8), shared.timberMat);
  seat.position.set(0.55, 0.52, 0);
  closeGroup.add(seat);
  for (const lz of [-1.4, 1.4]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.14), shared.darkStoneMat);
    leg.position.set(0.55, 0.24, lz);
    closeGroup.add(leg);
  }

  // Tall village lamp beside shelter
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.6, 8), shared.ironMat);
  pole.position.set(-1.3, 2.3, -3.1);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), shared.lampMat);
  lantern.position.set(-1.3, 4.65, -3.1);
  closeGroup.add(pole, lantern);

  const far = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 5.8), shared.ashlarMat);
  far.position.y = 1.4;
  farGroup.add(far);

  return { id: 'center_square', pos: { x, y, z }, closeGroup, farGroup };
}
