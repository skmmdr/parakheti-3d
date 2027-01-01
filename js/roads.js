import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

/**
 * Shared procedural road surface materials (asphalt, gravel, dirt, path) with
 * polygonOffset so ribbons sit crisply on terrain without z-fighting.
 */
export function createRoadMaterials() {
  const makeTex = (kind) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    let seed = kind.charCodeAt(0) * 9973 + kind.length * 31;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    if (kind === 'asphalt_marked' || kind === 'asphalt') {
      ctx.fillStyle = '#474c50';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 4500; i++) {
        const g = Math.floor(55 + rand() * 48);
        ctx.fillStyle = `rgb(${g},${g + 2},${g + 4})`;
        ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
      }
      // Subtle wheel tracks
      ctx.fillStyle = 'rgba(28,30,32,0.22)';
      ctx.fillRect(58, 0, 34, 256);
      ctx.fillRect(164, 0, 34, 256);
      // Edge wear / dust
      const gL = ctx.createLinearGradient(0, 0, 28, 0);
      gL.addColorStop(0, 'rgba(132,126,108,0.55)');
      gL.addColorStop(1, 'rgba(132,126,108,0)');
      ctx.fillStyle = gL;
      ctx.fillRect(0, 0, 28, 256);
      const gR = ctx.createLinearGradient(256, 0, 228, 0);
      gR.addColorStop(0, 'rgba(132,126,108,0.55)');
      gR.addColorStop(1, 'rgba(132,126,108,0)');
      ctx.fillStyle = gR;
      ctx.fillRect(228, 0, 28, 256);
      if (kind === 'asphalt_marked') {
        ctx.fillStyle = 'rgba(232,228,210,0.72)';
        ctx.fillRect(124, 18, 8, 92);
        ctx.fillRect(124, 146, 8, 92);
        // Thin edge lines
        ctx.fillStyle = 'rgba(225,222,205,0.42)';
        ctx.fillRect(14, 0, 4, 256);
        ctx.fillRect(238, 0, 4, 256);
      }
    } else if (kind === 'gravel') {
      ctx.fillStyle = '#8b8478';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 6000; i++) {
        const g = Math.floor(108 + rand() * 68);
        ctx.fillStyle = `rgb(${g + 6},${g + 2},${g - 6})`;
        const s = 1 + rand() * 2.6;
        ctx.fillRect(rand() * 256, rand() * 256, s, s);
      }
      ctx.fillStyle = 'rgba(92,86,74,0.22)';
      ctx.fillRect(50, 0, 40, 256);
      ctx.fillRect(166, 0, 40, 256);
    } else if (kind === 'dirt') {
      ctx.fillStyle = '#867359';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 4200; i++) {
        const v = Math.floor(96 + rand() * 52);
        ctx.fillStyle = `rgb(${v + 18},${v + 4},${v - 14})`;
        ctx.fillRect(rand() * 256, rand() * 256, 2.5, 2.5);
      }
      // Subtle grassy center strip on rural track
      ctx.fillStyle = 'rgba(84,108,58,0.40)';
      ctx.fillRect(102, 0, 52, 256);
      // Darker wheel ruts
      ctx.fillStyle = 'rgba(72,56,40,0.34)';
      ctx.fillRect(52, 0, 36, 256);
      ctx.fillRect(168, 0, 36, 256);
    } else {
      // path
      ctx.fillStyle = '#99896d';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 3000; i++) {
        const v = Math.floor(118 + rand() * 44);
        ctx.fillStyle = `rgb(${v + 14},${v + 4},${v - 10})`;
        ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  };

  const makeMat = (kind, rough, factor) =>
    new THREE.MeshStandardMaterial({
      map: makeTex(kind),
      roughness: rough,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: factor,
      polygonOffsetUnits: factor,
    });

  return {
    asphalt_marked: makeMat('asphalt_marked', 0.86, -2),
    asphalt: makeMat('asphalt', 0.88, -2),
    gravel: makeMat('gravel', 0.96, -1),
    dirt: makeMat('dirt', 0.98, -1),
    path: makeMat('path', 0.98, -1),
    shoulder: new THREE.MeshStandardMaterial({
      color: '#7a7768',
      roughness: 0.98,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  };
}

/**
 * Builds merged terrain-hugging road ribbons for one tile.
 * Returns { group, drawCount }.
 */
export function buildRoadsForTile(roads, terrain, mats, lod = 'near') {
  const group = new THREE.Group();
  if (!roads || roads.length === 0) return group;

  const buckets = new Map(); // matKey -> BufferGeometry[]
  const pushGeo = (key, geo) => {
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(geo);
  };

  const maxStep = lod === 'near' ? 5.0 : 14.0;
  for (const road of roads) {
    const pts = road.pts;
    if (!pts || pts.length < 2) continue;
    const width = road.width || 3.6;
    const halfW = width * 0.5;
    const cls = road.cls || 'residential';
    const surf = road.surface || 'gravel';

    let matKey = 'gravel';
    if (surf === 'asphalt') {
      matKey = cls === 'tertiary' ? 'asphalt_marked' : 'asphalt';
    } else if (surf === 'dirt' || surf === 'unpaved' || surf === 'ground') {
      matKey = cls === 'path' || cls === 'footway' ? 'path' : 'dirt';
    } else if (cls === 'path' || cls === 'footway') {
      matKey = 'path';
    }

    // Densify segments so long chords never dip beneath curved hillsides
    const sampled = [];
    let accLen = 0;
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i];
      if (i > 0) {
        const [ax, az] = pts[i - 1];
        const segLen = Math.hypot(px - ax, pz - az);
        const steps = Math.max(1, Math.ceil(segLen / maxStep));
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const sx = ax + (px - ax) * t;
          const sz = az + (pz - az) * t;
          accLen += segLen / steps;
          sampled.push([sx, sz, accLen]);
        }
        accLen += segLen / steps;
      }
      sampled.push([px, pz, accLen]);
    }
    if (sampled.length < 2) continue;

    const lift = surf === 'asphalt' ? 0.14 : 0.09;
    const geo = buildRibbon(sampled, halfW, lift, terrain, road.isBridge);
    pushGeo(matKey, geo);

    // Subtle stone/gravel shoulders along near asphalt roads
    if (lod === 'near' && surf === 'asphalt') {
      pushGeo('shoulder', buildRibbon(sampled, halfW + 0.55, 0.05, terrain, road.isBridge));
    }
  }

  for (const [key, list] of buckets.entries()) {
    if (list.length === 0) continue;
    const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mats[key] || mats.gravel);
    mesh.receiveShadow = lod === 'near';
    mesh.castShadow = false;
    mesh.name = `roads_${key}`;
    group.add(mesh);
    if (list.length > 1) {
      for (const g of list) g.dispose();
    }
  }
  return group;
}

function buildRibbon(sampled, halfW, lift, terrain, isBridge) {
  const n = sampled.length;
  // 3 vertices across width (left edge, crown center, right edge) so road conforms softly across slopes
  const cols = 3;
  const positions = new Float32Array(n * cols * 3);
  const uvs = new Float32Array(n * cols * 2);
  const indices = [];

  for (let i = 0; i < n; i++) {
    const [x, z, dist] = sampled[i];
    const [px, pz] = sampled[Math.max(0, i - 1)];
    const [nx, nz] = sampled[Math.min(n - 1, i + 1)];
    let tx = nx - px;
    let tz = nz - pz;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    // Right perpendicular
    const rx = -tz;
    const rz = tx;

    const xl = x - rx * halfW;
    const zl = z - rz * halfW;
    const xr = x + rx * halfW;
    const zr = z + rz * halfW;

    const extra = isBridge ? 0.55 : 0.0;
    const yl = terrain.sampleHeight(xl, zl) + lift + extra;
    const yc = terrain.sampleHeight(x, z) + lift + 0.03 + extra;
    const yr = terrain.sampleHeight(xr, zr) + lift + extra;

    const base = i * cols;
    positions[(base + 0) * 3 + 0] = xl;
    positions[(base + 0) * 3 + 1] = yl;
    positions[(base + 0) * 3 + 2] = zl;
    positions[(base + 1) * 3 + 0] = x;
    positions[(base + 1) * 3 + 1] = yc;
    positions[(base + 1) * 3 + 2] = z;
    positions[(base + 2) * 3 + 0] = xr;
    positions[(base + 2) * 3 + 1] = yr;
    positions[(base + 2) * 3 + 2] = zr;

    const v = dist / 6.0;
    uvs[(base + 0) * 2 + 0] = 0;
    uvs[(base + 0) * 2 + 1] = v;
    uvs[(base + 1) * 2 + 0] = 0.5;
    uvs[(base + 1) * 2 + 1] = v;
    uvs[(base + 2) * 2 + 0] = 1;
    uvs[(base + 2) * 2 + 1] = v;

    if (i < n - 1) {
      const a0 = i * cols;
      const b0 = (i + 1) * cols;
      indices.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1);
      indices.push(a0 + 1, a0 + 2, b0 + 1, b0 + 1, a0 + 2, b0 + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
