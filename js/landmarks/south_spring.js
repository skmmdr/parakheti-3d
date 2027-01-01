import * as THREE from 'three';
import { ll } from '../geo.js';

/**
 * 6. ქვედა წყარო (Lower Spring) — OSM node/1180203734 (43.33837, 42.54853).
 * Roofed Racha timber gable spring shelter over stone water trough.
 */
export function createSouthSpring(terrain, shared) {
  const { x, z } = ll(43.33837, 42.54853);
  const y = terrain.sampleHeight(x, z);
  const closeGroup = new THREE.Group();
  const farGroup = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.0, 3.8), shared.darkStoneMat);
  plinth.position.y = -0.95;
  closeGroup.add(plinth);
  for (const [px, pz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.7, 0.18), shared.timberMat);
    post.position.set(px, 1.35, pz);
    post.castShadow = true;
    closeGroup.add(post);
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.15, 1.65, 4), shared.roofTileMat);
  roof.rotation.y = Math.PI * 0.25;
  roof.position.y = 3.4;
  roof.castShadow = true;
  closeGroup.add(roof);

  const trough = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.78, 1.25), shared.ashlarMat);
  trough.position.set(0, 0.35, 0);
  const water = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.12, 0.92), shared.waterJetMat);
  water.position.set(0, 0.72, 0);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.65, 8), shared.ironMat);
  pipe.position.set(-0.6, 1.15, 0);
  pipe.rotation.z = Math.PI * 0.5;
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.48, 6), shared.waterJetMat);
  jet.position.set(-0.28, 0.9, 0);
  closeGroup.add(trough, water, pipe, jet);

  const far = new THREE.Mesh(new THREE.ConeGeometry(2.8, 2.8, 4), shared.roofTileMat);
  far.position.y = 1.6;
  farGroup.add(far);
  return { id: 'south_spring', pos: { x, y, z }, closeGroup, farGroup };
}
