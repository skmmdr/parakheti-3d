import * as THREE from 'three';
import { ll } from '../geo.js';

/**
 * 9. ცენტრალური მდელო და რაჭული ბეღელი (Central Meadow & Elevated Timber Granary)
 * Real OSM meadow way/723362103 (43.33633, 42.55007).
 */
export function createCentralMeadow(terrain, shared) {
  const { x, z } = ll(43.33633, 42.55007);
  const y = terrain.sampleHeight(x, z);
  const closeGroup = new THREE.Group();
  const farGroup = new THREE.Group();

  // Traditional elevated Racha timber Begheli (ბეღელი) resting on 4 carved stone piers
  for (const [px, pz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) {
    const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.8, 7), shared.darkStoneMat);
    pier.position.set(px, 0.2, pz);
    pier.castShadow = true;
    closeGroup.add(pier);
    // Flat slate mouse-guard cap on pier
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 8), shared.roofSlateMat);
    cap.position.set(px, 1.05, pz);
    closeGroup.add(cap);
  }
  const granary = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.7, 4.2), shared.timberMat);
  granary.position.set(0, 2.45, 0);
  granary.castShadow = true;
  granary.receiveShadow = true;
  const gRoof = new THREE.Mesh(new THREE.ConeGeometry(3.85, 2.2, 4), shared.roofTileMat);
  gRoof.rotation.y = Math.PI * 0.25;
  gRoof.position.y = 4.9;
  gRoof.castShadow = true;
  closeGroup.add(granary, gRoof);

  // Small wooden haystacks flanking the meadow
  const hayMat = new THREE.MeshStandardMaterial({ color: '#c4a958', roughness: 0.96 });
  for (const [hx, hz, hs] of [[-5.6, -2.5, 1.1], [-7.2, 0.8, 0.95], [5.8, -1.2, 1.0]]) {
    const gy = terrain.sampleHeight(x + hx, z + hz) - y;
    const h = new THREE.Mesh(new THREE.ConeGeometry(1.4 * hs, 2.4 * hs, 9), hayMat);
    h.position.set(hx, gy + 1.1 * hs, hz);
    h.castShadow = true;
    closeGroup.add(h);
  }

  const far = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.6, 4.2), shared.timberMat);
  far.position.y = 2.0;
  farGroup.add(far);
  return { id: 'central_meadow', pos: { x, y, z }, closeGroup, farGroup };
}
