import * as THREE from 'three';
import { ll } from '../geo.js';

/**
 * 2. მთავარანგელოზის ეკლესია (West Archangel Church) — OSM way/722457793 (43.33378, 42.55004).
 * Fitted cleanly to the real Overture/OSM building footprint, with octagonal drum,
 * conical slate dome, gold Georgian cross, arched portal, stone steps, and cypress accents.
 */
export function createWestChurch(terrain, shared) {
  const { x, z } = ll(43.33378, 42.55004);
  const y = terrain.sampleHeight(x, z);
  const closeGroup = new THREE.Group();
  const farGroup = new THREE.Group();

  // Base plinth extending 3 m into terrain slope
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.0, 7.2), shared.darkStoneMat);
  plinth.position.set(0, -1.4, 0);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  closeGroup.add(plinth);

  // Dressed stone church body matching real ~8.4 x 6.0 m footprint
  const body = new THREE.Mesh(new THREE.BoxGeometry(8.5, 5.8, 6.0), shared.ashlarMat);
  body.position.set(0, 3.2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  closeGroup.add(body);

  // Cross-gable roof wings
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-3.45, 0);
  roofShape.lineTo(3.45, 0);
  roofShape.lineTo(0, 2.2);
  roofShape.closePath();
  const mainRoofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 9.2, bevelEnabled: false });
  mainRoofGeo.rotateY(Math.PI * 0.5);
  mainRoofGeo.translate(-4.6, 6.0, 0);
  const mainRoof = new THREE.Mesh(mainRoofGeo, shared.roofSlateMat);
  mainRoof.castShadow = true;
  closeGroup.add(mainRoof);

  // Octagonal drum (ყელი) with narrow windows & conical slate dome (გუმბათი)
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 3.6, 8), shared.ashlarMat);
  drum.position.set(0.2, 8.6, 0);
  drum.castShadow = true;
  closeGroup.add(drum);

  const winMat = new THREE.MeshStandardMaterial({ color: '#1b2228', roughness: 0.35 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.35, 0.14), winMat);
    w.position.set(0.2 + Math.sin(a) * 1.78, 8.7, Math.cos(a) * 1.78);
    w.rotation.y = a;
    closeGroup.add(w);
  }

  const dome = new THREE.Mesh(new THREE.ConeGeometry(2.15, 3.1, 8), shared.roofSlateMat);
  dome.position.set(0.2, 11.9, 0);
  dome.castShadow = true;
  closeGroup.add(dome);

  // Cross finial
  const cv = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.9, 0.14), shared.goldCrossMat);
  cv.position.set(0.2, 14.1, 0);
  const ch = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.14), shared.goldCrossMat);
  ch.position.set(0.2, 14.4, 0);
  closeGroup.add(cv, ch);

  // Eastern apse & west arched portal
  const apse = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.2, 4.9, 14), shared.ashlarMat);
  apse.position.set(4.1, 2.9, 0);
  closeGroup.add(apse);
  const portal = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.4, 1.35), shared.timberMat);
  portal.position.set(-4.22, 1.8, 0);
  closeGroup.add(portal);
  for (let s = 0; s < 3; s++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.65 + s * 0.3, 0.25, 2.2), shared.darkStoneMat);
    st.position.set(-4.7 - s * 0.3, 0.45 - s * 0.2, 0);
    closeGroup.add(st);
  }

  // Slender cypress evergreens flanking the entrance
  const cypressMat = new THREE.MeshStandardMaterial({ color: '#24472c', roughness: 0.92 });
  for (const [cx, cz] of [[-5.6, -4.6], [-5.6, 4.6], [5.8, -4.2], [5.8, 4.2]]) {
    const gy = terrain.sampleHeight(x + cx, z + cz) - y;
    const cy = new THREE.Mesh(new THREE.ConeGeometry(0.85, 6.2, 7), cypressMat);
    cy.position.set(cx, gy + 3.0, cz);
    cy.castShadow = true;
    closeGroup.add(cy);
  }

  // Far LOD
  const fB = new THREE.Mesh(new THREE.BoxGeometry(8.5, 6.0, 6.0), shared.ashlarMat);
  fB.position.y = 3.0;
  const fD = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.8, 3.6, 8), shared.ashlarMat);
  fD.position.y = 8.4;
  const fC = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.0, 8), shared.roofSlateMat);
  fC.position.y = 11.7;
  farGroup.add(fB, fD, fC);

  return { id: 'west_church', pos: { x, y, z }, closeGroup, farGroup };
}
