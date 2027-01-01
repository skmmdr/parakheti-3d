import * as THREE from 'three';
import { createSamebaChurch } from './sameba_church.js';
import { createWestChurch } from './west_church.js';
import { createCenterSquare } from './center_square.js';
import { createHeritageOaks } from './heritage_oaks.js';
import { createNorthSpring } from './north_spring.js';
import { createSouthSpring } from './south_spring.js';
import { createEastViewpoint } from './east_viewpoint.js';
import { createNorthViewpoint } from './north_viewpoint.js';
import { createCentralMeadow } from './central_meadow.js';
import { createSevaCrossing } from './seva_crossing.js';

/**
 * Shared textured materials for all 10 hand-crafted Parakheti landmarks +
 * LOD loader (switches between detailed close mesh and lightweight far silhouette at 180 m).
 */
export function buildAllLandmarks(scene, terrain, manifest, buildingMats) {
  const shared = {
    ashlarMat: new THREE.MeshStandardMaterial({
      map: buildingMats.stoneTex,
      color: '#dfd5be',
      roughness: 0.9,
      metalness: 0.02,
    }),
    darkStoneMat: new THREE.MeshStandardMaterial({
      map: buildingMats.stoneTex,
      color: '#7d7a72',
      roughness: 0.95,
    }),
    timberMat: new THREE.MeshStandardMaterial({
      map: buildingMats.woodTex,
      color: '#9c724d',
      roughness: 0.9,
    }),
    roofTileMat: new THREE.MeshStandardMaterial({
      color: '#8f4733',
      roughness: 0.68,
      metalness: 0.16,
      side: THREE.DoubleSide,
    }),
    roofSlateMat: new THREE.MeshStandardMaterial({
      color: '#5a666c',
      roughness: 0.72,
      metalness: 0.2,
      side: THREE.DoubleSide,
    }),
    ironMat: new THREE.MeshStandardMaterial({
      color: '#2d3135',
      roughness: 0.45,
      metalness: 0.75,
    }),
    goldCrossMat: new THREE.MeshStandardMaterial({
      color: '#d4b257',
      roughness: 0.3,
      metalness: 0.85,
    }),
    waterJetMat: new THREE.MeshStandardMaterial({
      color: '#8fd2e8',
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.82,
    }),
    lampMat: new THREE.MeshStandardMaterial({
      color: '#f2ead0',
      emissive: new THREE.Color('#ffcb70'),
      emissiveIntensity: 0.0,
      roughness: 0.25,
    }),
    leafMat: new THREE.MeshStandardMaterial({
      color: '#3f6e33',
      roughness: 0.92,
      vertexColors: false,
    }),
    makeSignTexture(textLines, bg = '#2d4a35', fg = '#f5f2e8') {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 192;
      const ctx = c.getContext('2d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 192);
      ctx.strokeStyle = 'rgba(245,242,232,0.75)';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, 492, 172);
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      textLines.forEach((line, idx) => {
        ctx.font = idx === 0 ? 'bold 46px "Segoe UI", sans-serif' : '28px "Segoe UI", sans-serif';
        ctx.fillText(line, 256, textLines.length === 1 ? 96 : 70 + idx * 54);
      });
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    },
  };

  const creators = [
    createSamebaChurch,
    createWestChurch,
    createCenterSquare,
    createHeritageOaks,
    createNorthSpring,
    createSouthSpring,
    createEastViewpoint,
    createNorthViewpoint,
    createCentralMeadow,
    createSevaCrossing,
  ];

  const root = new THREE.Group();
  root.name = 'landmarks';
  const built = [];

  for (const fn of creators) {
    const lm = fn(terrain, shared, manifest);
    if (!lm) continue;
    const lod = new THREE.LOD();
    lod.name = `lm_${lm.id}`;
    lod.position.set(lm.pos.x, lm.pos.y, lm.pos.z);
    lod.addLevel(lm.closeGroup, 0);
    lod.addLevel(lm.farGroup, 180);
    root.add(lod);
    built.push(lm);
  }

  scene.add(root);

  return {
    count: built.length,
    updateNightGlow(nightFactor) {
      shared.lampMat.emissiveIntensity = nightFactor * 2.8;
    },
    update(camera) {
      root.traverse((obj) => {
        if (obj.isLOD) obj.update(camera);
      });
    },
  };
}
