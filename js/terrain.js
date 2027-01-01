import * as THREE from 'three';
import { TILE_SIZE } from './geo.js';

/**
 * Loads heightmap.bin + terrain-meta.json + Sentinel-2 ground texture,
 * provides the SINGLE height truth `sampleHeight(x, z)` and `sampleNormal(x, z)`,
 * builds 200x200 m terrain tiles (near/far LOD) and the 500–800 m outer skirt + horizon ridge.
 */
export async function loadTerrainSystem() {
  const [meta, hmBuf, s2Tex] = await Promise.all([
    fetch('./data/terrain-meta.json').then((r) => r.json()),
    fetch('./data/heightmap.bin').then((r) => r.arrayBuffer()),
    new THREE.TextureLoader().loadAsync('./tex/ground_s2.jpg'),
  ]);

  const data = new Uint16Array(hmBuf);
  const { minX, maxX, minZ, maxZ, cols, rows, step, minY, maxY, outlineXZ } = meta;
  const spanY = maxY - minY;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  s2Tex.colorSpace = THREE.SRGBColorSpace;
  s2Tex.wrapS = THREE.ClampToEdgeWrapping;
  s2Tex.wrapT = THREE.ClampToEdgeWrapping;
  s2Tex.anisotropy = 4;

  // Procedural tileable micro-grain detail texture for close-up ground crispness
  const detailTex = makeMicroDetailTexture();

  // Shared terrain material (D3D11-safe standard material with vertex slope tinting)
  const terrainMat = new THREE.MeshStandardMaterial({
    map: s2Tex,
    roughness: 0.94,
    metalness: 0.0,
    vertexColors: true,
    bumpMap: detailTex,
    bumpScale: 0.14,
  });

  const farTerrainMat = new THREE.MeshStandardMaterial({
    map: s2Tex,
    roughness: 0.96,
    metalness: 0.0,
    vertexColors: true,
  });

  function sampleRaw(ix, iz) {
    const cx = Math.max(0, Math.min(cols - 1, ix));
    const cz = Math.max(0, Math.min(rows - 1, iz));
    return minY + (data[cz * cols + cx] / 65535) * spanY;
  }

  /** Bilinear height query in true metres ASL at local world coordinates (x, z). */
  function sampleHeight(x, z) {
    const fx = (x - minX) / step;
    const fz = (z - minZ) / step;
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = Math.max(0, Math.min(1, fx - ix));
    const tz = Math.max(0, Math.min(1, fz - iz));
    const h00 = sampleRaw(ix, iz);
    const h10 = sampleRaw(ix + 1, iz);
    const h01 = sampleRaw(ix, iz + 1);
    const h11 = sampleRaw(ix + 1, iz + 1);
    const hx0 = h00 + (h10 - h00) * tx;
    const hx1 = h01 + (h11 - h01) * tx;
    return hx0 + (hx1 - hx0) * tz;
  }

  /** Central-difference terrain normal at (x, z). */
  function sampleNormal(x, z, out = new THREE.Vector3()) {
    const d = 2.0;
    const hL = sampleHeight(x - d, z);
    const hR = sampleHeight(x + d, z);
    const hU = sampleHeight(x, z - d);
    const hD = sampleHeight(x, z + d);
    out.set(hL - hR, 2.0 * d, hU - hD).normalize();
    return out;
  }

  /** Build a 200x200 m heightfield mesh aligned to tile (tx, tz). */
  function createTileMesh(tx, tz, lod = 'near') {
    const segs = lod === 'near' ? 24 : 8;
    const x0 = tx * TILE_SIZE;
    const z0 = tz * TILE_SIZE;
    const geo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const colors = new Float32Array(pos.count * 3);
    const nTmp = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      const wx = x0 + TILE_SIZE * 0.5 + pos.getX(i);
      const wz = z0 + TILE_SIZE * 0.5 + pos.getZ(i);
      const wy = sampleHeight(wx, wz);
      pos.setXYZ(i, wx, wy, wz);

      // UV mapped cleanly onto [-1600, +1600] Sentinel-2 texture
      const u = (wx - minX) / spanX;
      const v = 1.0 - (wz - minZ) / spanZ;
      uv.setXY(i, u, v);

      // Slope tinting: rocky warm-grey on steep slopes, rich tint on gentle green slopes
      sampleNormal(wx, wz, nTmp);
      const slope = 1.0 - nTmp.y;
      const rockMix = Math.max(0, Math.min(1, (slope - 0.14) / 0.28));
      const base = 0.96 + ((wy - minY) / Math.max(1, spanY)) * 0.08;
      colors[i * 3 + 0] = THREE.MathUtils.lerp(base * 0.98, 0.88, rockMix);
      colors[i * 3 + 1] = THREE.MathUtils.lerp(base * 1.02, 0.84, rockMix);
      colors[i * 3 + 2] = THREE.MathUtils.lerp(base * 0.94, 0.78, rockMix);
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    // Add subtle downward edge skirts along all 4 sides so LOD transitions never show sky cracks
    const meshGeo = addTileSkirts(geo, segs, 18.0);
    geo.dispose();

    const mesh = new THREE.Mesh(meshGeo, lod === 'near' ? terrainMat : farTerrainMat);
    mesh.receiveShadow = lod === 'near';
    mesh.castShadow = false;
    mesh.name = `terrain_${tx}_${tz}_${lod}`;
    return mesh;
  }

  /**
   * Builds continuous low-res DEM skirt covering the entire [-1600,+1600] square
   * (slightly recessed beneath active tiles) + layered distant Racha mountain silhouette ring.
   */
  function createOuterSkirt(activeTileKeys) {
    const group = new THREE.Group();
    group.name = 'outer_skirt';

    // Continuous DEM underlay & outer skirt so ZERO T-junction holes or voids can ever appear
    const cells = 64; // 50 m spacing across 3200 m -> 8k triangles, 1 draw call
    const skirtGeo = new THREE.PlaneGeometry(spanX, spanZ, cells, cells);
    skirtGeo.rotateX(-Math.PI / 2);
    const sp = skirtGeo.attributes.position;
    const suv = skirtGeo.attributes.uv;
    const scol = new Float32Array(sp.count * 3);
    const nTmp = new THREE.Vector3();

    for (let i = 0; i < sp.count; i++) {
      const wx = sp.getX(i);
      const wz = sp.getZ(i);
      const tx = Math.floor(wx / TILE_SIZE);
      const tz = Math.floor(wz / TILE_SIZE);
      // Drop underneath active inner tiles so active meshes win cleanly; stay flush outside
      let nearActive = false;
      for (let dz = -1; dz <= 1 && !nearActive; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (activeTileKeys.has(`${tx + dx}_${tz + dz}`)) {
            nearActive = true;
            break;
          }
        }
      }
      const drop = nearActive ? 3.2 : 0.0;
      const wy = sampleHeight(wx, wz) - drop;
      sp.setXYZ(i, wx, wy, wz);
      suv.setXY(i, (wx - minX) / spanX, 1.0 - (wz - minZ) / spanZ);
      sampleNormal(wx, wz, nTmp);
      const rock = Math.max(0, Math.min(1, (1.0 - nTmp.y - 0.14) / 0.28));
      scol[i * 3 + 0] = THREE.MathUtils.lerp(0.92, 0.82, rock);
      scol[i * 3 + 1] = THREE.MathUtils.lerp(0.96, 0.78, rock);
      scol[i * 3 + 2] = THREE.MathUtils.lerp(0.88, 0.74, rock);
    }
    skirtGeo.setAttribute('color', new THREE.BufferAttribute(scol, 3));
    skirtGeo.computeVertexNormals();
    const skirtMesh = new THREE.Mesh(skirtGeo, farTerrainMat);
    skirtMesh.receiveShadow = false;
    group.add(skirtMesh);

    // Distant Racha mountain silhouette ring beyond the 1.6 km DEM skirt (r=1540..2550 m)
    const ringSegs = 72;
    const rInner = 1520;
    const rOuter = 2500;
    const rPos = [];
    const rCol = [];
    const rIdx = [];
    const baseY = (minY + maxY) * 0.5;
    for (let i = 0; i <= ringSegs; i++) {
      const a = (i / ringSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const ix = ca * rInner;
      const iz = sa * rInner;
      const iy = sampleHeight(ix, iz) - 8.0;

      // Subtle layered Caucasus ridgeline height profile (lower & greener so sky breathes cleanly)
      const ridgeNoise =
        Math.sin(a * 3.0 + 0.7) * 48 +
        Math.cos(a * 7.0 - 1.2) * 32 +
        Math.sin(a * 11.0 + 2.1) * 18;
      const northBoost = Math.max(0, -sa) * 75;
      const oy = Math.max(iy + 20, baseY + 60 + ridgeNoise + northBoost);

      rPos.push(ix, iy, iz);
      rCol.push(0.24, 0.34, 0.24);
      rPos.push(ca * rOuter, oy, sa * rOuter);
      rCol.push(0.30, 0.40, 0.44);

      if (i < ringSegs) {
        const k = i * 2;
        rIdx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    ringGeo.setAttribute('color', new THREE.Float32BufferAttribute(rCol, 3));
    ringGeo.setIndex(rIdx);
    ringGeo.computeVertexNormals();
    const ringMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    group.add(ringMesh);

    return group;
  }

  return {
    meta,
    minY,
    maxY,
    outlineXZ,
    sampleHeight,
    sampleNormal,
    createTileMesh,
    createOuterSkirt,
  };
}

function addTileSkirts(srcGeo, segs, depth) {
  const posAttr = srcGeo.attributes.position;
  const uvAttr = srcGeo.attributes.uv;
  const normAttr = srcGeo.attributes.normal;
  const colAttr = srcGeo.attributes.color;
  const srcIdx = srcGeo.index ? Array.from(srcGeo.index.array) : [];

  const positions = Array.from(posAttr.array);
  const uvs = Array.from(uvAttr.array);
  const normals = Array.from(normAttr.array);
  const colors = Array.from(colAttr.array);
  const indices = [...srcIdx];

  const stride = segs + 1;
  const borders = [
    Array.from({ length: stride }, (_, i) => i), // top (-z)
    Array.from({ length: stride }, (_, i) => segs * stride + i), // bottom (+z)
    Array.from({ length: stride }, (_, i) => i * stride), // left (-x)
    Array.from({ length: stride }, (_, i) => i * stride + segs), // right (+x)
  ];

  for (const edge of borders) {
    const startV = positions.length / 3;
    for (const vi of edge) {
      positions.push(positions[vi * 3], positions[vi * 3 + 1] - depth, positions[vi * 3 + 2]);
      uvs.push(uvs[vi * 2], uvs[vi * 2 + 1]);
      normals.push(normals[vi * 3], normals[vi * 3 + 1], normals[vi * 3 + 2]);
      colors.push(colors[vi * 3] * 0.85, colors[vi * 3 + 1] * 0.85, colors[vi * 3 + 2] * 0.85);
    }
    for (let i = 0; i < segs; i++) {
      const t0 = edge[i];
      const t1 = edge[i + 1];
      const b0 = startV + i;
      const b1 = startV + i + 1;
      indices.push(t0, b0, t1, t1, b0, b1);
      indices.push(t0, t1, b0, t1, b1, b0);
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  out.setIndex(indices);
  out.computeBoundingSphere();
  return out;
}

function makeMicroDetailTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 256);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 256 * 256; i++) {
    const v = Math.floor(110 + rand() * 36);
    img.data[i * 4 + 0] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  return tex;
}
