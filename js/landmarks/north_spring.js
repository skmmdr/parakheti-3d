import * as THREE from 'three';
import { ll } from '../geo.js';

/**
 * 5. ჩრდილოეთის წყარო (North Spring) — OSM node/1180203756 (43.33723, 42.55374).
 */
export function createNorthSpring(terrain, shared) {
  const { x, z } = ll(43.33723, 42.55374);
  const y = terrain.sampleHeight(x, z);
  const closeGroup = new THREE.Group();
  const farGroup = new THREE.Group();

  const wall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.7, 0.9), shared.ashlarMat);
  wall.position.set(0, 0.9, 0);
  wall.castShadow = true;
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 0.6), shared.darkStoneMat);
  wingL.position.set(-2.1, 0.4, 0.45);
  wingL.rotation.y = 0.45;
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 0.6), shared.darkStoneMat);
  wingR.position.set(2.1, 0.4, 0.45);
  wingR.rotation.y = -0.45;
  const trough = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.8, 1.15), shared.darkStoneMat);
  trough.position.set(0, 0.25, 0.85);
  const water = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 0.85), shared.waterJetMat);
  water.position.set(0, 0.62, 0.85);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.45, 8), shared.ironMat);
  spout.rotation.x = Math.PI * 0.5;
  spout.position.set(0, 1.32, 0.52);
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.68, 6), shared.waterJetMat);
  jet.position.set(0, 0.97, 0.72);
  jet.rotation.x = 0.2;
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.46), shared.timberMat);
  bench.position.set(0, 0.5, 2.2);
  const signTex = shared.makeSignTexture(['წყარო'], '#524b42', '#f7f3e4');
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.4, 0.08), new THREE.MeshStandardMaterial({ map: signTex }));
  plaque.position.set(0, 1.9, 0.47);
  closeGroup.add(wall, wingL, wingR, trough, water, spout, jet, bench, plaque);

  const far = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.4, 1.6), shared.ashlarMat);
  far.position.y = 0.8;
  farGroup.add(far);
  return { id: 'north_spring', pos: { x, y, z }, closeGroup, farGroup };
}
