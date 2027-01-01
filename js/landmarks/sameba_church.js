import * as THREE from 'three';
import { ll } from '../geo.js';

/**
 * 1. ფარახეთის სამების ეკლესია (Sameba Church) — OSM node/1180204520 (43.33616, 42.54085).
 * Restored medieval Racha dressed-stone hall church (დარბაზული ეკლესია) with semicircular
 * eastern apse, arched narrow windows, wooden portal, cross finial, perimeter churchyard wall,
 * arched gate, and Georgian stone gravestones in the mapped cemetery.
 */
export function createSamebaChurch(terrain, shared) {
  const { x, z } = ll(43.33616, 42.54085);
  const y = terrain.sampleHeight(x, z);
  const closeGroup = new THREE.Group();
  const farGroup = new THREE.Group();

  // Heavy stone plinth anchored 3.5 m down into steep southern ridge slope
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.8, 4.6, 13.4), shared.darkStoneMat);
  plinth.position.set(0, -1.6, 0);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  closeGroup.add(plinth);

  // Main dressed-stone nave (running east-west: rotated so apse points east +x)
  const nave = new THREE.Mesh(new THREE.BoxGeometry(11.6, 6.2, 6.8), shared.ashlarMat);
  nave.position.set(-0.4, 3.6, 0);
  nave.castShadow = true;
  nave.receiveShadow = true;
  closeGroup.add(nave);

  // Semicircular eastern apse
  const apse = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.7, 5.4, 16, 1, false, 0, Math.PI), shared.ashlarMat);
  apse.position.set(5.35, 3.2, 0);
  apse.rotation.y = Math.PI * 0.5;
  apse.castShadow = true;
  closeGroup.add(apse);

  const apseRoof = new THREE.Mesh(new THREE.ConeGeometry(2.95, 2.1, 16, 1, false, 0, Math.PI), shared.roofTileMat);
  apseRoof.position.set(5.35, 6.95, 0);
  apseRoof.rotation.y = Math.PI * 0.5;
  closeGroup.add(apseRoof);

  // Pitched nave roof with Georgian stone cornice ledges
  const roofGeo = new THREE.CylinderGeometry(0.1, 4.55, 12.6, 4, 1);
  roofGeo.rotateY(Math.PI * 0.25);
  roofGeo.rotateZ(Math.PI * 0.5);
  // Build clean extruded gable prism instead
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-3.9, 0);
  gableShape.lineTo(3.9, 0);
  gableShape.lineTo(0, 2.65);
  gableShape.closePath();
  const roofGeom = new THREE.ExtrudeGeometry(gableShape, { depth: 12.4, bevelEnabled: false });
  roofGeom.rotateY(Math.PI * 0.5);
  roofGeom.translate(-6.6, 6.65, 0);
  const roof = new THREE.Mesh(roofGeom, shared.roofTileMat);
  roof.castShadow = true;
  closeGroup.add(roof);
  roofGeo.dispose();

  // Cornice band
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.28, 7.4), shared.darkStoneMat);
  cornice.position.set(-0.4, 6.65, 0);
  closeGroup.add(cornice);

  // Arched recessed wooden door on north-west side & arched narrow windows
  const winMat = new THREE.MeshStandardMaterial({ color: '#1b2228', roughness: 0.35 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 0.35), shared.timberMat);
  door.position.set(-2.4, 2.0, -3.35);
  closeGroup.add(door);
  const doorArch = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.35, 0.45), shared.darkStoneMat);
  doorArch.position.set(-2.4, 3.35, -3.38);
  closeGroup.add(doorArch);
  // Stone steps up to portal
  for (let s = 0; s < 3; s++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.28, 0.55 + s * 0.3), shared.darkStoneMat);
    st.position.set(-2.4, 0.65 - s * 0.24, -3.85 - s * 0.25);
    closeGroup.add(st);
  }
  for (const wx of [-3.2, 0.2, 3.0]) {
    for (const wz of [-3.42, 3.42]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.55, 0.2), winMat);
      w.position.set(wx, 4.3, wz);
      closeGroup.add(w);
    }
  }
  // Eastern apse slit window
  const ew = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.55, 0.5), winMat);
  ew.position.set(7.95, 3.9, 0);
  closeGroup.add(ew);

  // Georgian stone/gold cross finial on eastern gable
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.8, 0.14), shared.goldCrossMat);
  crossV.position.set(5.45, 9.8, 0);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.95), shared.goldCrossMat);
  crossH.position.set(5.45, 10.1, 0);
  closeGroup.add(crossV, crossH);

  // Small western stone belfry arch (სამრეკლო)
  const belfryBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.0, 2.4), shared.ashlarMat);
  belfryBase.position.set(-8.2, 1.8, 0);
  const belfryTop = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.2, 6), shared.roofTileMat);
  belfryTop.position.set(-8.2, 5.9, 0);
  for (const [bx, bz] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.8, 8), shared.ashlarMat);
    p.position.set(-8.2 + bx, 4.1, bz);
    closeGroup.add(p);
  }
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.65, 10), shared.goldCrossMat);
  bell.position.set(-8.2, 4.2, 0);
  closeGroup.add(belfryBase, belfryTop, bell);

  // Perimeter stone churchyard wall (გალავანი) leaving north entry gate
  const walls = [
    [0, 11.5, 23.0, 1.6, 0.65],
    [-11.5, 0, 0.65, 1.6, 23.0],
    [11.5, 0, 0.65, 1.6, 23.0],
    [-6.6, -11.5, 9.8, 1.6, 0.65],
    [6.6, -11.5, 9.8, 1.6, 0.65],
  ];
  for (const [wx, wz, sx, sy, sz] of walls) {
    const wy = terrain.sampleHeight(x + wx, z + wz) - y;
    const w = new THREE.Mesh(new THREE.BoxGeometry(sx, sy + 2.0, sz), shared.darkStoneMat);
    w.position.set(wx, wy + sy * 0.5 - 1.0, wz);
    w.castShadow = true;
    closeGroup.add(w);
  }

  // Respectful cemetery stone markers (eastern/southern side)
  for (let i = 0; i < 8; i++) {
    const gx = -7 + (i % 4) * 3.8;
    const gz = 6.8 + Math.floor(i / 4) * 2.5;
    const gy = terrain.sampleHeight(x + gx, z + gz) - y;
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.2, 0.16), shared.ashlarMat);
    st.position.set(gx, gy + 0.5, gz);
    closeGroup.add(st);
  }

  // Far LOD silhouette (< 100 tris)
  const fNave = new THREE.Mesh(new THREE.BoxGeometry(12, 6.5, 7), shared.ashlarMat);
  fNave.position.y = 3.2;
  const fRoof = new THREE.Mesh(new THREE.ConeGeometry(5.5, 3.0, 4), shared.roofTileMat);
  fRoof.scale.set(1.5, 1, 0.9);
  fRoof.rotation.y = Math.PI * 0.25;
  fRoof.position.y = 8.0;
  farGroup.add(fNave, fRoof);

  return { id: 'sameba_church', pos: { x, y, z }, closeGroup, farGroup };
}
