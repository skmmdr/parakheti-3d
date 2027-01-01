import * as THREE from 'three';
import { ll } from '../geo.js';

/**
 * 4. უძველესი მუხები და ცენტრალური წყარო (Heritage Oaks & Spring)
 * Real OSM mapped Oaks: (43.33910, 42.55266) and (43.33806, 42.55146)
 * Real OSM mapped Spring: (43.33874, 42.55106)
 */
export function createHeritageOaks(terrain, shared) {
  const springLL = ll(43.33874, 42.55106);
  const x = springLL.x + 3.2; // Set cleanly off asphalt shoulder
  const z = springLL.z;
  const y = terrain.sampleHeight(x, z);
  const closeGroup = new THREE.Group();
  const farGroup = new THREE.Group();

  const barkMat = new THREE.MeshStandardMaterial({ color: '#4d3a2c', roughness: 0.96 });
  const oakLeafMat = new THREE.MeshStandardMaterial({ color: '#396b2d', roughness: 0.9 });

  // Central arched stone roadside spring (წყარო)
  const spWall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.5, 0.9), shared.ashlarMat);
  spWall.position.set(0, 1.0, 0);
  spWall.castShadow = true;
  closeGroup.add(spWall);
  const spCap = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.25, 1.15), shared.darkStoneMat);
  spCap.position.set(0, 2.35, 0);
  closeGroup.add(spCap);
  const trough = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.72, 1.15), shared.darkStoneMat);
  trough.position.set(0, 0.25, 0.85);
  closeGroup.add(trough);
  const basinWater = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.85), shared.waterJetMat);
  basinWater.position.set(0, 0.58, 0.85);
  closeGroup.add(basinWater);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.45, 8), shared.ironMat);
  spout.rotation.x = Math.PI * 0.5;
  spout.position.set(0, 1.25, 0.55);
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.68, 6), shared.waterJetMat);
  jet.position.set(0, 0.91, 0.72);
  jet.rotation.x = 0.2;
  closeGroup.add(spout, jet);

  // Two monumental sculpted ancient Georgian Oaks placed at exact real OSM coordinates!
  const oaks = [
    ll(43.3380646, 42.5514554),
    ll(43.3390968, 42.5526641),
  ];
  for (let i = 0; i < oaks.length; i++) {
    const ox = oaks[i].x - x;
    const oz = oaks[i].z - z;
    const oy = terrain.sampleHeight(oaks[i].x, oaks[i].z) - y;

    const tree = new THREE.Group();
    tree.position.set(ox, oy - 0.5, oz);
    // Buttressed gnarled trunk
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.28, 5.8, 9), barkMat);
    trunk.position.y = 2.9;
    trunk.castShadow = true;
    tree.add(trunk);

    // 5 sprawling primary oak limbs + multi-tier canopy clusters
    for (let b = 0; b < 5; b++) {
      const a = (b / 5) * Math.PI * 2 + i * 0.8;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 4.4, 7), barkMat);
      limb.position.set(Math.cos(a) * 1.4, 5.6, Math.sin(a) * 1.4);
      limb.rotation.z = -Math.cos(a) * 0.72;
      limb.rotation.x = Math.sin(a) * 0.72;
      tree.add(limb);

      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(3.2 + (b % 2) * 0.6, 2), oakLeafMat);
      crown.scale.set(1.2, 0.76, 1.15);
      crown.position.set(Math.cos(a) * 3.1, 7.2 + (b % 2) * 0.7, Math.sin(a) * 3.1);
      crown.castShadow = true;
      tree.add(crown);
    }
    const topCrown = new THREE.Mesh(new THREE.IcosahedronGeometry(4.2, 2), oakLeafMat);
    topCrown.scale.set(1.2, 0.75, 1.2);
    topCrown.position.y = 9.2;
    topCrown.castShadow = true;
    tree.add(topCrown);

    closeGroup.add(tree);

    const fCrown = new THREE.Mesh(new THREE.IcosahedronGeometry(5.8, 1), oakLeafMat);
    fCrown.scale.set(1.15, 0.75, 1.15);
    fCrown.position.set(ox, oy + 7.2, oz);
    farGroup.add(fCrown);
  }

  return { id: 'heritage_oaks', pos: { x, y, z }, closeGroup, farGroup };
}
