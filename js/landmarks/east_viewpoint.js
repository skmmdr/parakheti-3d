import * as THREE from 'three';
import { ll } from '../geo.js';

/**
 * 7. აღმოსავლეთის გადმოსახედი (East Viewpoint) — OSM node/6784800461 (43.34134, 42.55228).
 * Panoramic timber deck overlooking the eastern valley & Seva, guardrail, signboard & bench.
 */
export function createEastViewpoint(terrain, shared) {
  const { x, z } = ll(43.34134, 42.55228);
  const y = terrain.sampleHeight(x, z);
  const closeGroup = new THREE.Group();
  const farGroup = new THREE.Group();

  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 6.2), shared.timberMat);
  deck.position.set(0.6, 0.5, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  closeGroup.add(deck);

  // Stilts seated deep into eastern drop-off
  for (const [sx, sz] of [[-1.9, -2.7], [3.1, -2.7], [-1.9, 2.7], [3.1, 2.7], [0.6, -2.7], [0.6, 2.7]]) {
    const gy = terrain.sampleHeight(x + sx, z + sz) - y;
    const h = Math.max(1.2, 0.5 - gy + 1.2);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, h, 0.22), shared.timberMat);
    post.position.set(sx, 0.5 - h * 0.5, sz);
    closeGroup.add(post);
  }
  // Wooden safety guardrail around east/north/south edges
  const rails = [
    [3.3, 1.45, 0, 0.14, 0.12, 6.2],
    [0.6, 1.45, -3.0, 5.6, 0.12, 0.14],
    [0.6, 1.45, 3.0, 5.6, 0.12, 0.14],
  ];
  for (const [rx, ry, rz, sx, sy, sz] of rails) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), shared.timberMat);
    r.position.set(rx, ry, rz);
    closeGroup.add(r);
  }
  for (const [px, pz] of [[3.3, -3.0], [3.3, 0], [3.3, 3.0], [0.6, -3.0], [0.6, 3.0], [-1.9, -3.0], [-1.9, 3.0]]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.14), shared.timberMat);
    p.position.set(px, 1.0, pz);
    closeGroup.add(p);
  }

  // Orientation signboard + picnic bench
  const signTex = shared.makeSignTexture(['აღმოსავლეთის ხედი', 'სევა · ჭეშორას ხეობა'], '#2a4734', '#f7f3e4');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 2.2), new THREE.MeshStandardMaterial({ map: signTex }));
  sign.position.set(3.25, 1.75, 0);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 2.6), shared.timberMat);
  bench.position.set(-0.6, 0.96, 0);
  closeGroup.add(sign, bench);

  const far = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.4, 6.2), shared.timberMat);
  far.position.y = 0.6;
  farGroup.add(far);
  return { id: 'east_viewpoint', pos: { x, y, z }, closeGroup, farGroup };
}
