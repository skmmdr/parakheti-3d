import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

/**
 * Stage B Racha/Georgian procedural architecture generator.
 * - Stone plinth extending down to minY - 1.6 m (never floats on steep slopes)
 * - oda_balcony: stone marani ground floor, protruding carved timber veranda/balcony,
 *   posts, balusters, fascia, roof extension, and exterior wooden stairs
 * - private_house: weathered plaster, recessed shuttered windows with night-glow emissiveMap, chimney
 * - barn_shed: weathered timber planks + corrugated roof
 * - soviet_civic: concrete/plaster civic facade, entry porch canopy, rhythmic window bays
 * - Skips any building flagged `skipGeneric: true` (rendered by hand-crafted landmarks!)
 */
export function createBuildingMaterials() {
  const { colorTex: wallTex, glowTex: wallGlowTex } = makeFacadeAndGlowTextures();
  const stoneTex = makeStoneTexture();
  const woodTex = makeWoodTexture();
  const roofMetalTex = makeRoofTexture('#7e3628', '#5c261c');
  const roofSlateTex = makeRoofTexture('#53595e', '#3c4145');

  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    emissive: new THREE.Color('#ffcb77'),
    emissiveMap: wallGlowTex,
    emissiveIntensity: 0.0,
    roughness: 0.88,
    metalness: 0.03,
    vertexColors: true,
  });

  const plinthMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    roughness: 0.96,
    metalness: 0.0,
    vertexColors: true,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.9,
    metalness: 0.02,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const roofMat = new THREE.MeshStandardMaterial({
    map: roofMetalTex,
    roughness: 0.62,
    metalness: 0.25,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const roofSlateMat = new THREE.MeshStandardMaterial({
    map: roofSlateTex,
    roughness: 0.78,
    metalness: 0.1,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  return {
    wallMat,
    plinthMat,
    woodMat,
    roofMat,
    roofSlateMat,
    stoneTex,
    woodTex,
    updateNightGlow(nightFactor) {
      wallMat.emissiveIntensity = nightFactor * 1.65;
    },
  };
}

function makeFacadeAndGlowTextures() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  const gc = document.createElement('canvas');
  gc.width = 512;
  gc.height = 512;
  const gctx = gc.getContext('2d');

  ctx.fillStyle = '#ece6da';
  ctx.fillRect(0, 0, 512, 512);
  gctx.fillStyle = '#000000';
  gctx.fillRect(0, 0, 512, 512);

  // Subtle weathered plaster speckle + rain streaks
  let seed = 4201;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 6500; i++) {
    const v = Math.floor(214 + rand() * 34);
    ctx.fillStyle = `rgb(${v},${v - 2},${v - 7})`;
    ctx.fillRect(rand() * 512, rand() * 512, 3, 3);
  }
  for (let i = 0; i < 40; i++) {
    const sx = rand() * 512;
    ctx.fillStyle = 'rgba(92,82,66,0.06)';
    ctx.fillRect(sx, 0, 4 + rand() * 14, 140 + rand() * 180);
  }

  // Two floor courses of deeply recessed Georgian windows with shutters & night glow
  const rows = [62, 304];
  const cols = [42, 200, 358];
  let wIdx = 0;
  for (const wy of rows) {
    for (const wx of cols) {
      wIdx++;
      const w = 96;
      const h = 132;
      // Decorative wooden/plaster shutters (Racha green/brown accents)
      if (wIdx % 2 === 0) {
        ctx.fillStyle = 'rgba(72, 92, 74, 0.72)';
        ctx.fillRect(wx - 22, wy, 18, h);
        ctx.fillRect(wx + w + 4, wy, 18, h);
      }
      // Deep recess shadow (top & left darker for 3D depth illusion)
      ctx.fillStyle = 'rgba(28,24,18,0.52)';
      ctx.fillRect(wx - 6, wy - 6, w + 12, h + 12);
      // Outer painted frame
      ctx.fillStyle = '#f2efe7';
      ctx.fillRect(wx - 2, wy - 2, w + 4, h + 4);
      // Inner reveal shadow
      ctx.fillStyle = 'rgba(20,24,28,0.75)';
      ctx.fillRect(wx + 2, wy + 2, w - 4, h - 4);
      // Window glass
      const lit = wIdx === 1 || wIdx === 4 || wIdx === 6;
      ctx.fillStyle = '#22313d';
      ctx.fillRect(wx + 6, wy + 6, w - 12, h - 12);
      // Subtle curtain / sky reflection
      const grad = ctx.createLinearGradient(wx, wy, wx + w, wy + h);
      grad.addColorStop(0, 'rgba(130,175,205,0.28)');
      grad.addColorStop(1, 'rgba(20,30,40,0.05)');
      ctx.fillStyle = grad;
      ctx.fillRect(wx + 6, wy + 6, w - 12, h - 12);
      // Mullions
      ctx.fillStyle = '#e6e0d4';
      ctx.fillRect(wx + w / 2 - 3, wy + 6, 6, h - 12);
      ctx.fillRect(wx + 6, wy + h * 0.44, w - 12, 6);
      // Protruding sill + drop shadow
      ctx.fillStyle = 'rgba(30,26,22,0.34)';
      ctx.fillRect(wx - 8, wy + h + 6, w + 16, 10);
      ctx.fillStyle = '#a49b8f';
      ctx.fillRect(wx - 10, wy + h - 2, w + 20, 10);

      // Night glow mask (some windows warm amber, some dim, some dark for realistic village life)
      if (lit) {
        const gGrad = gctx.createRadialGradient(
          wx + w * 0.5, wy + h * 0.52, 8,
          wx + w * 0.5, wy + h * 0.52, 62
        );
        gGrad.addColorStop(0, '#ffe3a3');
        gGrad.addColorStop(0.7, '#e39a42');
        gGrad.addColorStop(1, '#663a14');
        gctx.fillStyle = gGrad;
        gctx.fillRect(wx + 6, wy + 6, w - 12, h - 12);
        // keep mullions dark against lit glass!
        gctx.fillStyle = '#120a04';
        gctx.fillRect(wx + w / 2 - 3, wy + 6, 6, h - 12);
        gctx.fillRect(wx + 6, wy + h * 0.44, w - 12, 6);
      }
    }
    // Horizontal floor band & subtle base moisture darkening
    ctx.fillStyle = 'rgba(65,58,48,0.16)';
    ctx.fillRect(0, wy + 178, 512, 9);
  }
  const moist = ctx.createLinearGradient(0, 440, 0, 512);
  moist.addColorStop(0, 'rgba(60,54,44,0)');
  moist.addColorStop(1, 'rgba(48,44,36,0.22)');
  ctx.fillStyle = moist;
  ctx.fillRect(0, 440, 512, 72);

  const colorTex = new THREE.CanvasTexture(c);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.RepeatWrapping;
  colorTex.anisotropy = 4;

  const glowTex = new THREE.CanvasTexture(gc);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  glowTex.wrapS = THREE.RepeatWrapping;
  glowTex.wrapT = THREE.RepeatWrapping;
  return { colorTex, glowTex };
}

function makeStoneTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5c5850';
  ctx.fillRect(0, 0, 256, 128);
  let seed = 8191;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let row = 0; row < 6; row++) {
    let x = -(row % 2) * 18;
    const y = row * 21;
    while (x < 256) {
      const w = 22 + Math.floor(rand() * 26);
      const tone = Math.floor(110 + rand() * 58);
      const warm = Math.floor((rand() - 0.35) * 14);
      ctx.fillStyle = `rgb(${tone + 6 + warm},${tone + 2},${tone - 6 - warm * 0.4})`;
      ctx.fillRect(x + 2, y + 2, w - 3, 18);
      x += w;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b6240';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 31337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < 256; y += 22) {
    const t = Math.floor(115 + rand() * 38);
    ctx.fillStyle = `rgb(${t + 22},${t - 6},${t - 34})`;
    ctx.fillRect(0, y, 256, 20);
    ctx.fillStyle = 'rgba(30,18,10,0.45)';
    ctx.fillRect(0, y + 20, 256, 2);
  }
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,225,185,0.06)' : 'rgba(28,16,8,0.12)';
    ctx.fillRect(rand() * 256, rand() * 256, 24 + rand() * 40, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeRoofTexture(baseHex, seamHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = seamHex;
  for (let x = 0; x < 128; x += 12) ctx.fillRect(x, 0, 2, 128);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let x = 4; x < 128; x += 12) ctx.fillRect(x, 0, 2, 128);
  // Subtle roof weathering
  ctx.fillStyle = 'rgba(20,25,18,0.09)';
  ctx.fillRect(0, 96, 128, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function ensureCCW(poly) {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    area += x1 * z2 - x2 * z1;
  }
  return area > 0 ? [...poly].reverse() : poly;
}

function pushBox(pos, uv, col, cx, cy, cz, sx, sy, sz, rotY, color) {
  const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
  g.rotateY(rotY);
  g.translate(cx, cy, cz);
  const p = g.attributes.position.array;
  const u = g.attributes.uv.array;
  for (let i = 0; i < p.length; i++) pos.push(p[i]);
  for (let i = 0; i < u.length; i++) uv.push(u[i]);
  const vCount = g.attributes.position.count;
  for (let i = 0; i < vCount; i++) col.push(color.r, color.g, color.b);
  g.dispose();
}

export function buildBuildingsForTile(buildings, terrain, mats, lod = 'near') {
  const group = new THREE.Group();
  if (!buildings || buildings.length === 0) return group;

  const wPos = [], wUv = [], wCol = [];
  const pPos = [], pUv = [], pCol = [];
  const tPos = [], tUv = [], tCol = []; // wood (oda balconies, stairs, barns)
  const rPos = [], rUv = [], rCol = [];
  const rsPos = [], rsUv = [], rsCol = [];

  for (const b of buildings) {
    if (b.skipGeneric || !b.poly || b.poly.length < 3) continue;
    const poly = ensureCCW(b.poly);
    const n = poly.length;

    let minY = Infinity;
    let maxY = -Infinity;
    let cx = 0;
    let cz = 0;
    for (const [x, z] of poly) {
      const h = terrain.sampleHeight(x, z);
      if (h < minY) minY = h;
      if (h > maxY) maxY = h;
      cx += x;
      cz += z;
    }
    cx /= n;
    cz /= n;

    const archetype = b.archetype || 'private_house';
    const baseWallY = Math.max(maxY, minY + 0.55) - 0.1;
    const plinthBottom = minY - 1.6;
    const wallH = Math.max(2.6, b.height || 5.2);
    const pTop = baseWallY + (archetype === 'oda_balcony' ? 1.85 : 0.55);
    const wallBottomY = pTop;
    const eaveY = Math.max(wallBottomY + 2.1, baseWallY + wallH);
    const wallTopY = eaveY + 0.14;

    const hVal = hashStr(b.id || `${cx.toFixed(1)}_${cz.toFixed(1)}`);
    const wallColor = new THREE.Color('#eae2d3');
    const roofColor = new THREE.Color('#c86f4c');
    const woodColor = new THREE.Color(hVal % 2 === 0 ? '#b28459' : '#966842');
    const plinthColor = new THREE.Color(0.88 + (hVal % 5) * 0.02, 0.86 + (hVal % 5) * 0.02, 0.82 + (hVal % 5) * 0.02);
    let useSlate = false;

    if (archetype === 'barn_shed') {
      wallColor.set(hVal % 2 === 0 ? '#9c7d5a' : '#8a6c4e');
      roofColor.set(hVal % 3 === 0 ? '#9da3a6' : '#8d644e');
      useSlate = hVal % 2 === 0;
    } else if (archetype === 'oda_balcony') {
      wallColor.set(hVal % 3 === 0 ? '#e8d7b8' : hVal % 3 === 1 ? '#dfc9a6' : '#e8ded1');
      roofColor.set(hVal % 3 === 0 ? '#a94f35' : hVal % 3 === 1 ? '#617a65' : '#8e4a38');
      useSlate = hVal % 4 === 3;
    } else if (archetype === 'soviet_civic') {
      wallColor.set('#d2cfc4');
      roofColor.set('#7f868a');
      useSlate = true;
    } else {
      const palette = ['#ede7db', '#e4d6bc', '#d8dfd4', '#ebd5be', '#dad7d1'];
      wallColor.set(palette[hVal % palette.length]);
      const roofs = ['#b95a3d', '#5c7863', '#8c4936', '#697277'];
      roofColor.set(roofs[(hVal >> 3) % roofs.length]);
      useSlate = (hVal & 3) === 3;
    }

    // Track longest edge for Oda veranda/balcony placement
    let bestEdge = null;
    let bestEdgeLen = 0;

    let uRun = 0;
    const isWoodWalls = archetype === 'barn_shed';
    const destPos = isWoodWalls ? tPos : wPos;
    const destUv = isWoodWalls ? tUv : wUv;
    const destCol = isWoodWalls ? tCol : wCol;

    for (let i = 0; i < n; i++) {
      const [ax, az] = poly[i];
      const [bx, bz] = poly[(i + 1) % n];
      const segLen = Math.hypot(bx - ax, bz - az);
      if (segLen < 0.05) continue;
      if (segLen > bestEdgeLen) {
        bestEdgeLen = segLen;
        bestEdge = [ax, az, bx, bz, segLen];
      }
      const u0 = uRun / 6.0;
      uRun += segLen;
      const u1 = uRun / 6.0;
      const vWall = Math.max(0.5, (wallTopY - wallBottomY) / 5.4);

      destPos.push(
        ax, wallBottomY, az, bx, wallBottomY, bz, bx, wallTopY, bz,
        ax, wallBottomY, az, bx, wallTopY, bz, ax, wallTopY, az
      );
      destUv.push(u0, 0, u1, 0, u1, vWall, u0, 0, u1, vWall, u0, vWall);
      for (let k = 0; k < 6; k++) destCol.push(wallColor.r, wallColor.g, wallColor.b);

      // Stone plinth / marani ground floor extending firmly below minY (strictly below wallBottomY — zero overlap!)
      pPos.push(
        ax, plinthBottom, az, bx, plinthBottom, bz, bx, pTop, bz,
        ax, plinthBottom, az, bx, pTop, bz, ax, pTop, az
      );
      const pv = (pTop - plinthBottom) / 2.2;
      pUv.push(u0, 0, u1, 0, u1, pv, u0, 0, u1, pv, u0, pv);
      for (let k = 0; k < 6; k++) pCol.push(plinthColor.r, plinthColor.g, plinthColor.b);
    }

    // Roof geometry
    const roofH =
      archetype === 'barn_shed' ? 1.45 : Math.min(3.5, Math.max(1.85, (b.width || 6) * 0.31));
    const peakY = eaveY + roofH;
    const overhang = archetype === 'soviet_civic' ? 0.35 : 0.58;
    const expanded = poly.map(([x, z]) => {
      const dx = x - cx;
      const dz = z - cz;
      const len = Math.hypot(dx, dz) || 1;
      return [x + (dx / len) * overhang, z + (dz / len) * overhang];
    });

    const trP = useSlate ? rsPos : rPos;
    const trU = useSlate ? rsUv : rUv;
    const trC = useSlate ? rsCol : rCol;

    if (n === 4 && b.ridge && lod === 'near') {
      const [rx0, rz0, rx1, rz1] = b.ridge;
      for (let i = 0; i < 4; i++) {
        const [ax, az] = expanded[i];
        const [bx, bz] = expanded[(i + 1) % 4];
        const mx = (ax + bx) * 0.5;
        const mz = (az + bz) * 0.5;
        const d0 = Math.hypot(mx - rx0, mz - rz0);
        const d1 = Math.hypot(mx - rx1, mz - rz1);
        const segLen = Math.hypot(bx - ax, bz - az);
        const nextLen = Math.hypot(
          expanded[(i + 1) % 4][0] - expanded[(i + 2) % 4][0],
          expanded[(i + 1) % 4][1] - expanded[(i + 2) % 4][1]
        );
        if (segLen < nextLen * 0.88) {
          const [px, pz] = d0 < d1 ? [rx0, rz0] : [rx1, rz1];
          trP.push(ax, eaveY - 0.08, az, bx, eaveY - 0.08, bz, px, peakY, pz);
          trU.push(0, 0, segLen / 3, 0, segLen / 6, 1.5);
          for (let k = 0; k < 3; k++) trC.push(roofColor.r, roofColor.g, roofColor.b);
        } else {
          const pA = Math.hypot(ax - rx0, az - rz0) < Math.hypot(ax - rx1, az - rz1) ? [rx0, rz0] : [rx1, rz1];
          const pB = pA[0] === rx0 && pA[1] === rz0 ? [rx1, rz1] : [rx0, rz0];
          trP.push(
            ax, eaveY - 0.08, az, bx, eaveY - 0.08, bz, pB[0], peakY, pB[1],
            ax, eaveY - 0.08, az, pB[0], peakY, pB[1], pA[0], peakY, pA[1]
          );
          trU.push(0, 0, segLen / 3, 0, segLen / 3, 2, 0, 0, segLen / 3, 2, 0, 2);
          for (let k = 0; k < 6; k++) trC.push(roofColor.r, roofColor.g, roofColor.b);
        }
      }
    } else {
      for (let i = 0; i < n; i++) {
        const [ax, az] = expanded[i];
        const [bx, bz] = expanded[(i + 1) % n];
        const segLen = Math.hypot(bx - ax, bz - az);
        trP.push(ax, eaveY - 0.08, az, bx, eaveY - 0.08, bz, cx, peakY, cz);
        trU.push(0, 0, segLen / 3, 0, segLen / 6, 1.8);
        for (let k = 0; k < 3; k++) trC.push(roofColor.r, roofColor.g, roofColor.b);
      }
    }

    // Near-LOD signature Racha architectural details!
    if (lod === 'near') {
      // Chimney on houses & civic buildings
      if (archetype === 'oda_balcony' || archetype === 'private_house') {
        const chX = cx + ((hVal % 3) - 1) * 1.1;
        const chZ = cz + (((hVal >> 2) % 3) - 1) * 1.0;
        pushBox(pPos, pUv, pCol, chX, peakY + 0.15, chZ, 0.58, 1.5, 0.58, 0, plinthColor);
        pushBox(rsPos, rsUv, rsCol, chX, peakY + 0.94, chZ, 0.72, 0.12, 0.72, 0, new THREE.Color('#5a5652'));
      }

      // Traditional carved wooden Oda veranda / balcony + exterior wooden staircase
      if (archetype === 'oda_balcony' && bestEdge && bestEdgeLen >= 5.2) {
        const [ax, az, bx, bz, segLen] = bestEdge;
        const ex = (bx - ax) / segLen;
        const ez = (bz - az) / segLen;
        // Outward normal for CCW top-down XZ edge: (-ez, ex)? Let's verify using centroid!
        let nx = ez;
        let nz = -ex;
        const mx = (ax + bx) * 0.5;
        const mz = (az + bz) * 0.5;
        if ((mx + nx - cx) * (mx + nx - cx) + (mz + nz - cz) * (mz + nz - cz) < (mx - cx) * (mx - cx) + (mz - cz) * (mz - cz)) {
          nx = -nx;
          nz = -nz;
        }
        const rotY = Math.atan2(ex, -ez); // aligns box local X along edge? Wait: Box X is along (cos(rotY), -sin(rotY)) -> use atan2(-ez, ex)!
        const boxRotY = Math.atan2(-ez, ex);
        const depth = 1.45;
        const verY = baseWallY + 2.05;
        const spanLen = Math.min(segLen - 0.5, 11.5);
        const vcx = mx + nx * (depth * 0.52);
        const vcz = mz + nz * (depth * 0.52);

        // Timber deck floor
        pushBox(tPos, tUv, tCol, vcx, verY, vcz, spanLen, 0.16, depth, boxRotY, woodColor);
        // Front handrail & lower skirt
        const railX = mx + nx * (depth - 0.08);
        const railZ = mz + nz * (depth - 0.08);
        pushBox(tPos, tUv, tCol, railX, verY + 0.96, railZ, spanLen, 0.1, 0.12, boxRotY, woodColor);
        pushBox(tPos, tUv, tCol, railX, verY + 0.48, railZ, spanLen, 0.72, 0.08, boxRotY, new THREE.Color('#c89f70'));
        // Decorative upper carved fascia under balcony roof
        pushBox(tPos, tUv, tCol, railX, eaveY - 0.16, railZ, spanLen, 0.28, 0.09, boxRotY, new THREE.Color('#d2ab7a'));
        // Posts down to stone footing + up to eave canopy
        const posts = Math.max(3, Math.floor(spanLen / 2.6) + 1);
        for (let pi = 0; pi < posts; pi++) {
          const frac = (pi / (posts - 1) - 0.5) * spanLen;
          const ppx = railX + ex * frac;
          const ppz = railZ + ez * frac;
          const groundHere = terrain.sampleHeight(ppx, ppz);
          const colH = eaveY - groundHere;
          pushBox(tPos, tUv, tCol, ppx, groundHere + colH * 0.5, ppz, 0.15, Math.max(1.5, colH), 0.15, boxRotY, woodColor);
        }
        // Extended porch roof awning over balcony
        pushBox(trP, trU, trC, vcx, eaveY + 0.06, vcz, spanLen + 0.6, 0.12, depth + 0.65, boxRotY, roofColor);

        // Exterior wooden staircase from balcony end to ground
        const sTopX = railX - ex * (spanLen * 0.42);
        const sTopZ = railZ - ez * (spanLen * 0.42);
        const steps = 6;
        for (let si = 0; si < steps; si++) {
          const f = (si + 0.5) / steps;
          const stX = sTopX + nx * (0.4 + f * 2.1);
          const stZ = sTopZ + nz * (0.4 + f * 2.1);
          const stGround = terrain.sampleHeight(stX, stZ);
          const stY = THREE.MathUtils.lerp(verY, stGround + 0.18, f);
          pushBox(tPos, tUv, tCol, stX, stY, stZ, 1.05, 0.12, 0.36, boxRotY, woodColor);
        }
        void rotY;
      }

      // Soviet civic concrete entry porch canopy
      if (archetype === 'soviet_civic' && bestEdge && bestEdgeLen >= 6) {
        const [ax, az, bx, bz, segLen] = bestEdge;
        const ex = (bx - ax) / segLen;
        const ez = (bz - az) / segLen;
        let nx = ez, nz = -ex;
        const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
        if ((mx + nx - cx) * (mx + nx - cx) + (mz + nz - cz) * (mz + nz - cz) < (mx - cx) * (mx - cx) + (mz - cz) * (mz - cz)) {
          nx = -nx; nz = -nz;
        }
        const boxRotY = Math.atan2(-ez, ex);
        const canopyX = mx + nx * 1.1;
        const canopyZ = mz + nz * 1.1;
        pushBox(pPos, pUv, pCol, canopyX, baseWallY + 2.9, canopyZ, 3.6, 0.22, 2.2, boxRotY, new THREE.Color('#c8c4b8'));
      }
    }
  }

  const add = (pos, uv, col, mat, name, cast) => {
    if (pos.length === 0) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = cast && lod === 'near';
    mesh.receiveShadow = lod === 'near';
    mesh.name = name;
    group.add(mesh);
  };

  add(wPos, wUv, wCol, mats.wallMat, 'bldg_walls', true);
  add(pPos, pUv, pCol, mats.plinthMat, 'bldg_plinths', true);
  add(tPos, tUv, tCol, mats.woodMat, 'bldg_wood', true);
  add(rPos, rUv, rCol, mats.roofMat, 'bldg_roofs', true);
  add(rsPos, rsUv, rsCol, mats.roofSlateMat, 'bldg_roofs_slate', true);

  return group;
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
