import * as THREE from 'three';
import { ll } from '../geo.js';

/**
 * 8. ჩრდილოეთის გადმოსახედი (North Viewpoint) — OSM node/11888382135 (43.33682, 42.55859).
 */
export function createNorthViewpoint(terrain, shared) {
  const { x, z } = ll(43.33682, 42.55859);
  const y = terrain.sampleHeight(x, z);
  const closeGroup = new THREE.Group();
  const farGroup = new THREE.Group();

  const stonePad = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 2.2, 10), shared.darkStoneMat);
  stonePad.position.y = -0.85;
  stonePad.receiveShadow = true;
  closeGroup.add(stonePad);

  const cairn = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.9, 7), shared.ashlarMat);
  cairn.position.set(-2.2, 1.15, -0.8);
  closeGroup.add(cairn);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 0.14), shared.timberMat);
  rail.position.set(0, 1.25, -3.1);
  closeGroup.add(rail);
  for (const px of [-2.2, 0, 2.2]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.16), shared.timberMat);
    post.position.set(px, 0.72, -3.1);
    closeGroup.add(post);
  }
  const signTex = shared.makeSignTexture(['რაჭის ქედი', 'ჩრდილოეთის გადმოსახედი'], '#2b4738', '#f5f2e6');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 0.1), new THREE.MeshStandardMaterial({ map: signTex }));
  sign.position.set(0, 1.75, -3.1);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.55), shared.timberMat);
  bench.position.set(0.6, 0.72, 1.0);
  closeGroup.add(sign, bench);

  const far = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.2, 1.8, 8), shared.darkStoneMat);
  far.position.y = 0.2;
  farGroup.add(far);
  return { id: 'north_viewpoint', pos: { x, y, z }, closeGroup, farGroup };
}
