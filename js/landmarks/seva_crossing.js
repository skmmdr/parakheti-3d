import * as THREE from 'three';
import { ll } from '../geo.js';

/**
 * 10. ფარახეთი–სევის გზა და ხევის ხიდი (Parakheti–Seva Road Bridge & Stream Crossing)
 * Positioned along OSM way/720914637 (43.34676, 42.54687) toward eastern ravine stream.
 */
export function createSevaCrossing(terrain, shared) {
  const { x, z } = ll(43.34676, 42.54687);
  const y = terrain.sampleHeight(x, z);
  const closeGroup = new THREE.Group();
  const farGroup = new THREE.Group();

  // Stone bridge abutments anchored deep into ravine banks
  for (const bx of [-4.2, 4.2]) {
    const ab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 4.2, 4.4), shared.darkStoneMat);
    ab.position.set(bx, -1.5, 0);
    ab.castShadow = true;
    closeGroup.add(ab);
  }
  // Timber bridge deck spanning 8.6 m
  const deck = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.34, 3.8), shared.timberMat);
  deck.position.set(0, 0.55, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  closeGroup.add(deck);

  // Wooden guardrails
  for (const rz of [-1.78, 1.78]) {
    const top = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.14, 0.14), shared.timberMat);
    top.position.set(0, 1.5, rz);
    const mid = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.1, 0.1), shared.timberMat);
    mid.position.set(0, 1.05, rz);
    closeGroup.add(top, mid);
    for (const px of [-4.2, -2.1, 0, 2.1, 4.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 0.16), shared.timberMat);
      post.position.set(px, 1.05, rz);
      closeGroup.add(post);
    }
  }

  // Georgian directional signpost ("სევა · ფარახეთი")
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.9, 8), shared.timberMat);
  signPost.position.set(-5.2, 1.4, -2.2);
  const signTex = shared.makeSignTexture(['სევა → 2 კმ', '← ფარახეთი'], '#284a36', '#f7f3e4');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.8, 0.1), new THREE.MeshStandardMaterial({ map: signTex }));
  sign.position.set(-5.2, 2.55, -2.2);
  closeGroup.add(signPost, sign);

  const far = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.4, 3.8), shared.timberMat);
  far.position.y = 0.6;
  farGroup.add(far);
  return { id: 'seva_road_stream', pos: { x, y, z }, closeGroup, farGroup };
}
