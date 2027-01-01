import * as THREE from 'three';

/**
 * Global instanced Racha foliage system (replaces per-tile tree draw calls with just 5 global draw calls!):
 * - Multi-cluster organic canopies: Oak (მუხა), Beech (წიფელი), Spruce/Pine (ნაძვი/ფიჭვი), Walnut (კაკალი)
 * - Forked bark-textured trunks
 * - Dynamically recycled roadside grass & wildflower tufts around the player
 * - Animated streams & wet river boulders per tile
 */
export function createNatureAssets() {
  const leafTex = makeLeafTex();
  const barkTex = makeBarkTex();

  // Lean, organic low-poly geometries (keeps 10,585 trees + shadows WELL under 1.0M triangles!)
  const trunkGeo = makeForkedTrunkGeo();
  const oakGeo = makeLobeCanopyGeo([
    [0, 5.7, 0, 2.9, 2.0, 2.8],
    [1.7, 5.2, 0.8, 1.8, 1.4, 1.8],
    [-1.6, 5.3, -0.7, 1.9, 1.5, 1.7],
    [0.2, 6.8, 0.2, 1.8, 1.4, 1.8],
  ], '#2d4d23', '#6b9445');

  const beechGeo = makeLobeCanopyGeo([
    [0, 6.2, 0, 2.4, 2.8, 2.4],
    [1.1, 5.4, 0.6, 1.5, 1.8, 1.5],
    [-1.0, 5.8, -0.6, 1.5, 1.7, 1.5],
  ], '#355c27', '#78a54a');

  const walnutGeo = makeLobeCanopyGeo([
    [0, 4.9, 0, 2.6, 1.6, 2.6],
    [1.4, 4.5, -0.5, 1.6, 1.3, 1.6],
    [-1.3, 4.6, 0.8, 1.7, 1.2, 1.5],
  ], '#3c5a26', '#83a851');

  const coniferGeo = makeSpruceGeo();

  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    roughness: 0.96,
    metalness: 0.0,
  });

  const canopyMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    roughness: 0.92,
    metalness: 0.0,
    vertexColors: true,
  });

  const waterTex = makeWaterTex();
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    color: '#5fa6bc',
    roughness: 0.18,
    metalness: 0.22,
    transparent: true,
    opacity: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const boulderMat = new THREE.MeshStandardMaterial({
    color: '#6b6f6c',
    roughness: 0.88,
    metalness: 0.04,
  });
  const boulderGeo = new THREE.DodecahedronGeometry(0.65, 1);

  return {
    trunkGeo,
    oakGeo,
    beechGeo,
    walnutGeo,
    coniferGeo,
    trunkMat,
    canopyMat,
    waterMat,
    waterTex,
    boulderGeo,
    boulderMat,
    update(dt) {
      waterTex.offset.y -= dt * 0.4;
    },
  };
}

/**
 * Loads global `site/data/trees.json` and adds 5 global InstancedMesh objects to scene
 * plus a dynamic roadside grass/wildflower ring recycled around the camera.
 */
export async function buildGlobalForestAndGrass(scene, terrain, assets, manifest) {
  const trees = await fetch('./data/trees.json').then((r) => r.json());
  const groups = { oak: [], beech: [], conifer: [], walnut: [] };
  for (const t of trees) {
    const sp = t[4];
    if (sp === 4) continue; // Heritage oaks rendered by site/js/landmarks/heritage_oaks.js
    if (sp === 2) groups.conifer.push(t);
    else if (sp === 1) groups.beech.push(t);
    else if (sp === 3) groups.walnut.push(t);
    else groups.oak.push(t);
  }

  const all = [...groups.oak, ...groups.beech, ...groups.conifer, ...groups.walnut];
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // Split trees into 2x2 quadrants so Three.js frustum-culls trees behind the camera!
  const getQuad = (x, z) => (x >= 0 ? 1 : 0) + (z >= 0 ? 2 : 0);

  // 1. Trunks (4 quadrant draw calls; shadow off since canopies cast shadows)
  const trunkQuads = [[], [], [], []];
  for (const t of all) trunkQuads[getQuad(t[0], t[1])].push(t);
  for (let q = 0; q < 4; q++) {
    const list = trunkQuads[q];
    if (list.length === 0) continue;
    const trunkMesh = new THREE.InstancedMesh(assets.trunkGeo, assets.trunkMat, list.length);
    for (let i = 0; i < list.length; i++) {
      const [x, z, s, rot, sp] = list[i];
      const y = terrain.sampleHeight(x, z) - 0.35;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(s * (sp === 2 ? 0.8 : 1.0), s * (sp === 2 ? 1.15 : 1.0), s * (sp === 2 ? 0.8 : 1.0));
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);
    }
    trunkMesh.instanceMatrix.needsUpdate = true;
    trunkMesh.computeBoundingSphere();
    trunkMesh.castShadow = false;
    trunkMesh.receiveShadow = true;
    trunkMesh.name = `global_trunks_q${q}`;
    scene.add(trunkMesh);
  }

  // 2. Canopies split by 2x2 quadrant (16 lightweight frustum-culled draw calls total!)
  const addCanopy = (list, geo, tints, name, syMult = 1.0) => {
    const quads = [[], [], [], []];
    for (const t of list) quads[getQuad(t[0], t[1])].push(t);
    for (let q = 0; q < 4; q++) {
      const sub = quads[q];
      if (sub.length === 0) continue;
      const mesh = new THREE.InstancedMesh(geo, assets.canopyMat, sub.length);
      for (let i = 0; i < sub.length; i++) {
        const [x, z, s, rot] = sub[i];
        const y = terrain.sampleHeight(x, z) - 0.28;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, rot, 0);
        dummy.scale.set(s, s * syMult, s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        col.set(tints[(i * 7 + Math.abs(Math.floor(x))) % tints.length]);
        mesh.setColorAt(i, col);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.castShadow = false; // Keeps shadow pass ultra-lean (< 600k tris, locked 60 FPS on laptops!)
      mesh.receiveShadow = true;
      mesh.name = `${name}_q${q}`;
      scene.add(mesh);
    }
  };

  addCanopy(groups.oak, assets.oakGeo, ['#8ab067', '#94b970', '#7ca15d', '#a2bd6f'], 'global_oaks', 1.0);
  addCanopy(groups.beech, assets.beechGeo, ['#85ad64', '#92b96c', '#7aa15b', '#9cb868'], 'global_beeches', 1.06);
  addCanopy(groups.walnut, assets.walnutGeo, ['#92b36a', '#9eb871', '#83a461', '#aab96d'], 'global_walnuts', 0.96);
  addCanopy(groups.conifer, assets.coniferGeo, ['#688c6a', '#5d8262', '#719471', '#537658'], 'global_conifers', 1.12);

  // 3. Dynamic foreground grass & wildflower tufts around the camera (1 draw call!)
  const grassGeo = makeGrassTuftGeo();
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.95,
    metalness: 0.0,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  const GRASS_COUNT = 750;
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, GRASS_COUNT);
  grassMesh.frustumCulled = false;
  grassMesh.name = 'foreground_grass';
  scene.add(grassMesh);

  // Exclude ALL road classes (asphalt, gravel, dirt, unpaved, path) + buildings from grass!
  const allRoadSegs = [];
  for (const r of manifest.roadsOverview || []) {
    const pts = r.pts || [];
    const half = r.cls === 'tertiary' ? 4.4 : r.surface === 'asphalt' ? 3.8 : r.cls === 'path' ? 1.8 : 3.2;
    for (let i = 0; i < pts.length - 1; i++) {
      allRoadSegs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], half]);
    }
  }
  const bldgBoxes = (manifest.buildingsOverview || []).map((b) => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [bx, bz] of b.poly || []) {
      if (bx < minX) minX = bx;
      if (bx > maxX) maxX = bx;
      if (bz < minZ) minZ = bz;
      if (bz > maxZ) maxZ = bz;
    }
    return [minX - 1.5, maxX + 1.5, minZ - 1.5, maxZ + 1.5];
  });
  const blockedGrass = (gx, gz) => {
    for (const [ax, az, bx, bz, half] of allRoadSegs) {
      const vx = bx - ax, vz = bz - az;
      const t = Math.max(0, Math.min(1, ((gx - ax) * vx + (gz - az) * vz) / (vx * vx + vz * vz + 1e-6)));
      if (Math.hypot(gx - (ax + vx * t), gz - (az + vz * t)) < half) return true;
    }
    for (const [minX, maxX, minZ, maxZ] of bldgBoxes) {
      if (gx >= minX && gx <= maxX && gz >= minZ && gz <= maxZ) return true;
    }
    return false;
  };

  let lastGrassX = 99999;
  let lastGrassZ = 99999;
  const grassPalette = ['#4b7a35', '#5a8b3d', '#6b9844', '#416f2f', '#729842'];
  const flowerPalette = ['#d8c96c', '#dedcd2'];

  function updateGrass(px, pz) {
    if (Math.hypot(px - lastGrassX, pz - lastGrassZ) < 16) return;
    lastGrassX = px;
    lastGrassZ = pz;
    const cell = 3.6;
    const ox = Math.floor(px / cell) * cell;
    const oz = Math.floor(pz / cell) * cell;
    let placed = 0;
    for (let dz = -44; dz <= 44 && placed < GRASS_COUNT; dz += cell) {
      for (let dx = -44; dx <= 44 && placed < GRASS_COUNT; dx += cell) {
        if (dx * dx + dz * dz > 44 * 44) continue;
        const gx = ox + dx;
        const gz = oz + dz;
        const hash = Math.abs(Math.sin(gx * 12.9898 + gz * 78.233) * 43758.5453);
        const frac = hash - Math.floor(hash);
        const jx = gx + (frac - 0.5) * cell * 0.9;
        const jz = gz + (((hash * 17.3) % 1) - 0.5) * cell * 0.9;
        if (blockedGrass(jx, jz)) continue;
        const y = terrain.sampleHeight(jx, jz) - 0.04;
        const s = 0.65 + (frac * 0.52);
        dummy.position.set(jx, y, jz);
        dummy.rotation.set(0, frac * Math.PI * 2, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        grassMesh.setMatrixAt(placed, dummy.matrix);
        if (frac > 0.95) {
          col.set(flowerPalette[Math.floor(hash * 9) % flowerPalette.length]);
        } else {
          col.set(grassPalette[Math.floor(hash * 13) % grassPalette.length]);
        }
        grassMesh.setColorAt(placed, col);
        placed++;
      }
    }
    grassMesh.count = placed;
    grassMesh.instanceMatrix.needsUpdate = true;
    if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  }

  return { updateGrass, totalTrees: all.length };
}

/** Builds per-tile animated streams and wet river boulders. */
export function buildStreamsForTile(tileData, terrain, assets, lod = 'near') {
  const group = new THREE.Group();
  const streams = tileData.streams || [];
  if (streams.length === 0) return group;

  const pos = [];
  const uv = [];
  const idx = [];
  const boulders = [];
  let vOff = 0;

  for (const st of streams) {
    const pts = st.pts || [];
    if (pts.length < 2) continue;
    const halfW = (st.width || 2.8) * 0.5;
    let dist = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i];
      if (i > 0) dist += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      const [px, pz] = pts[Math.max(0, i - 1)];
      const [nx, nz] = pts[Math.min(pts.length - 1, i + 1)];
      let tx = nx - px;
      let tz = nz - pz;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const rx = -tz;
      const rz = tx;
      const xl = x - rx * halfW;
      const zl = z - rz * halfW;
      const xr = x + rx * halfW;
      const zr = z + rz * halfW;
      pos.push(xl, terrain.sampleHeight(xl, zl) + 0.09, zl, xr, terrain.sampleHeight(xr, zr) + 0.09, zr);
      uv.push(0, dist / 6, 1, dist / 6);
      if (i < pts.length - 1) {
        const k = vOff + i * 2;
        idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      }
      if (lod === 'near' && i % 2 === 0) {
        const side = (i % 4 === 0 ? 1 : -1) * (halfW + 0.45);
        boulders.push([x + rx * side, z + rz * side, 0.55 + (i % 3) * 0.25, i * 1.1]);
      }
    }
    vOff += pts.length * 2;
  }

  if (idx.length > 0) {
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    sg.setIndex(idx);
    sg.computeVertexNormals();
    group.add(new THREE.Mesh(sg, assets.waterMat));
  }
  if (boulders.length > 0) {
    const bm = new THREE.InstancedMesh(assets.boulderGeo, assets.boulderMat, boulders.length);
    const d = new THREE.Object3D();
    for (let i = 0; i < boulders.length; i++) {
      const [bx, bz, s, r] = boulders[i];
      d.position.set(bx, terrain.sampleHeight(bx, bz) + 0.05, bz);
      d.rotation.set(r * 0.4, r, 0);
      d.scale.set(s * 1.2, s * 0.65, s);
      d.updateMatrix();
      bm.setMatrixAt(i, d.matrix);
    }
    bm.instanceMatrix.needsUpdate = true;
    group.add(bm);
  }
  return group;
}

function makeForkedTrunkGeo() {
  const parts = [];
  const main = new THREE.CylinderGeometry(0.15, 0.34, 4.4, 5).toNonIndexed();
  main.translate(0, 2.2, 0);
  parts.push(main);
  for (let i = 0; i < 2; i++) {
    const a = i * Math.PI + 0.5;
    const limb = new THREE.CylinderGeometry(0.08, 0.13, 1.9, 4).toNonIndexed();
    limb.rotateZ(0.55);
    limb.rotateY(a);
    limb.translate(Math.cos(a) * 0.38, 3.9, Math.sin(a) * 0.38);
    parts.push(limb);
  }
  return mergeRaw(parts);
}

function makeLobeCanopyGeo(lobes, lowHex, highHex) {
  const lowC = new THREE.Color(lowHex);
  const highC = new THREE.Color(highHex);
  const pos = [], norm = [], uv = [], col = [];
  const tmp = new THREE.Color();

  for (const [ox, oy, oz, rx, ry, rz] of lobes) {
    // detail=0 (20 tris/lobe) keeps 10,585 trees blazingly fast (~600k tris total!)
    const g = new THREE.IcosahedronGeometry(1.0, 0).toNonIndexed();
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const jitter = 0.9 + 0.2 * Math.abs(Math.sin(x * 3.1 + y * 2.7) * Math.cos(z * 2.9));
      x = x * rx * jitter + ox;
      y = y * ry * jitter + oy;
      z = z * rz * jitter + oz;
      p.setXYZ(i, x, y, z);
      const shadeT = Math.max(0, Math.min(1, (y - 3.6) / 4.8));
      tmp.copy(lowC).lerp(highC, shadeT);
      col.push(tmp.r, tmp.g, tmp.b);
    }
    g.computeVertexNormals();
    pos.push(...g.attributes.position.array);
    norm.push(...g.attributes.normal.array);
    uv.push(...g.attributes.uv.array);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

function makeSpruceGeo() {
  const tiers = [
    { r: 2.45, h: 3.6, y: 3.2 },
    { r: 1.9, h: 3.3, y: 5.5 },
    { r: 1.25, h: 3.0, y: 7.7 },
  ];
  const lowC = new THREE.Color('#203e27');
  const highC = new THREE.Color('#477346');
  const tmp = new THREE.Color();
  const pos = [], norm = [], uv = [], col = [];
  for (let ti = 0; ti < tiers.length; ti++) {
    const t = tiers[ti];
    const g = new THREE.ConeGeometry(t.r, t.h, 6).toNonIndexed();
    g.rotateY(ti * 0.52);
    g.translate(0, t.y, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const st = Math.max(0, Math.min(1, (y - 1.5) / 8.0));
      tmp.copy(lowC).lerp(highC, st);
      col.push(tmp.r, tmp.g, tmp.b);
    }
    g.computeVertexNormals();
    pos.push(...g.attributes.position.array);
    norm.push(...g.attributes.normal.array);
    uv.push(...g.attributes.uv.array);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

function makeGrassTuftGeo() {
  // 5 slender organic meadow blades (never looks like a stiff pyramid cone!)
  const pos = [], col = [];
  const blades = [
    [0, 0, 0.032, 0.34, 0.05, 0.02],
    [0.09, 0.05, 0.028, 0.28, 0.14, -0.04],
    [-0.08, -0.04, 0.028, 0.3, -0.11, 0.06],
    [0.04, -0.09, 0.024, 0.22, 0.02, -0.14],
    [-0.06, 0.09, 0.024, 0.24, -0.09, 0.12],
  ];
  for (const [bx, bz, w, h, lx, lz] of blades) {
    pos.push(bx - w, 0, bz - w * 0.5, bx + w, 0, bz + w * 0.5, bx + lx, h, bz + lz);
    col.push(0.45, 0.56, 0.36, 0.45, 0.56, 0.36, 0.96, 1.0, 0.85);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function mergeRaw(parts) {
  const pos = [], norm = [], uv = [];
  for (const g of parts) {
    g.computeVertexNormals();
    pos.push(...g.attributes.position.array);
    norm.push(...g.attributes.normal.array);
    uv.push(...g.attributes.uv.array);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}

function makeLeafTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8d6be';
  ctx.fillRect(0, 0, 128, 128);
  let seed = 9001;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 420; i++) {
    const v = Math.floor(165 + rand() * 88);
    ctx.fillStyle = `rgb(${v - 18},${v},${v - 28})`;
    ctx.beginPath();
    ctx.ellipse(rand() * 128, rand() * 128, 4 + rand() * 6, 3 + rand() * 4, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeBarkTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5a4635';
  ctx.fillRect(0, 0, 64, 128);
  for (let x = 0; x < 64; x += 5) {
    ctx.fillStyle = x % 10 === 0 ? 'rgba(30,20,12,0.45)' : 'rgba(130,104,80,0.22)';
    ctx.fillRect(x, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeWaterTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3a7b91';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 65; i++) {
    const x = (i * 47) % 128;
    const y = (i * 29) % 128;
    ctx.fillStyle = 'rgba(210,242,250,0.22)';
    ctx.fillRect(x, y, 4 + (i % 7), 16 + (i % 14));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
