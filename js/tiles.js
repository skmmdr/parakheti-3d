import * as THREE from 'three';
import { tileCoords } from './geo.js';
import { createRoadMaterials, buildRoadsForTile } from './roads.js';
import { createBuildingMaterials, buildBuildingsForTile } from './buildings.js';
import { createNatureAssets, buildStreamsForTile } from './nature.js';

/**
 * 200 m tile streamer with strict incremental per-frame budget (< 5 ms),
 * near/far LOD switching, and outer skirt continuity.
 * Trees, fences, and poles are rendered globally via InstancedMesh for ultra-low draw calls!
 */
export function createTileManager(scene, terrain, manifest) {
  const roadMats = createRoadMaterials();
  const buildingMats = createBuildingMaterials();
  const natureAssets = createNatureAssets();

  const tileIndex = new Map();
  for (const t of manifest.tiles || []) {
    tileIndex.set(`${t.tx}_${t.tz}`, t);
  }
  const activeTileKeys = new Set(tileIndex.keys());

  // Permanent simplified outer DEM skirt + distant Racha mountain horizon ring
  const outerSkirt = terrain.createOuterSkirt(activeTileKeys);
  scene.add(outerSkirt);

  const tilesGroup = new THREE.Group();
  tilesGroup.name = 'tiles';
  scene.add(tilesGroup);

  const NEAR_DIST = 2; // Chebyshev radius (5x5 = up to 25 near tiles = 1x1 km high detail)
  const FAR_DIST = 7;  // Load entire ~77-tile village footprint as far/near

  // State per tile key: { key, tx, tz, data, fetching, nearGroup, farGroup, activeLod, builtStep }
  const state = new Map();
  const queue = [];

  function ensureTileRecord(key, meta) {
    let rec = state.get(key);
    if (!rec) {
      rec = {
        key,
        tx: meta.tx,
        tz: meta.tz,
        data: null,
        fetching: false,
        desiredLod: 'far',
        activeLod: null,
        group: null,
        pendingGroup: null,
        step: 0, // 0=terrain, 1=roads, 2=buildings, 3=nature, 4=done
        buildingLod: null,
      };
      state.set(key, rec);
    }
    return rec;
  }

  function fetchTileData(rec) {
    if (rec.fetching || rec.data) return;
    rec.fetching = true;
    fetch(`./data/tiles/t_${rec.tx}_${rec.tz}.json`)
      .then((r) => (r.ok ? r.json() : { roads: [], buildings: [], trees: [], streams: [], fences: [] }))
      .then((d) => {
        rec.data = d;
        rec.fetching = false;
        enqueueBuild(rec, rec.desiredLod);
      })
      .catch(() => {
        rec.data = { roads: [], buildings: [], trees: [], streams: [], fences: [] };
        rec.fetching = false;
        enqueueBuild(rec, rec.desiredLod);
      });
  }

  function enqueueBuild(rec, lod) {
    if (rec.activeLod === lod && rec.buildingLod === null) return;
    if (rec.buildingLod === lod) return;
    rec.buildingLod = lod;
    rec.pendingGroup = new THREE.Group();
    rec.pendingGroup.name = `tile_${rec.key}_${lod}`;
    rec.step = 0;
    // Remove duplicate entries for same tile
    const idx = queue.indexOf(rec);
    if (idx !== -1) queue.splice(idx, 1);
    queue.push(rec);
  }

  function disposeGroup(group) {
    if (!group) return;
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
  }

  function update(anchorPos, dt) {
    natureAssets.update(dt);

    const { tx: ctx, tz: ctz } = tileCoords(anchorPos.x, anchorPos.z);

    // Update desired LOD for every tile in the village manifest
    for (const [key, meta] of tileIndex.entries()) {
      const dist = Math.max(Math.abs(meta.tx - ctx), Math.abs(meta.tz - ctz));
      if (dist > FAR_DIST) continue;
      const desired = dist <= NEAR_DIST ? 'near' : 'far';
      const rec = ensureTileRecord(key, meta);
      rec.desiredLod = desired;
      if (!rec.data) {
        fetchTileData(rec);
      } else if (rec.activeLod !== desired && rec.buildingLod !== desired) {
        enqueueBuild(rec, desired);
      }
    }

    // Prioritize nearest tiles first in build queue
    queue.sort((a, b) => {
      const da = Math.max(Math.abs(a.tx - ctx), Math.abs(a.tz - ctz));
      const db = Math.max(Math.abs(b.tx - ctx), Math.abs(b.tz - ctz));
      return da - db;
    });

    // Strict incremental per-frame time budget (< 5.0 ms)
    const t0 = performance.now();
    const BUDGET_MS = 5.0;

    while (queue.length > 0) {
      const rec = queue[0];
      const lod = rec.buildingLod;

      if (rec.step === 0) {
        rec.pendingGroup.add(terrain.createTileMesh(rec.tx, rec.tz, lod));
        rec.step = 1;
      } else if (rec.step === 1) {
        const rg = buildRoadsForTile(rec.data.roads, terrain, roadMats, lod);
        if (rg.children.length > 0) rec.pendingGroup.add(rg);
        rec.step = 2;
      } else if (rec.step === 2) {
        const bg = buildBuildingsForTile(rec.data.buildings, terrain, buildingMats, lod);
        if (bg.children.length > 0) rec.pendingGroup.add(bg);
        rec.step = 3;
      } else if (rec.step === 3) {
        const ng = buildStreamsForTile(rec.data, terrain, natureAssets, lod);
        if (ng.children.length > 0) rec.pendingGroup.add(ng);
        rec.step = 4;
      } else {
        // Swap into scene cleanly
        if (rec.group) {
          tilesGroup.remove(rec.group);
          disposeGroup(rec.group);
        }
        rec.group = rec.pendingGroup;
        rec.pendingGroup = null;
        rec.activeLod = lod;
        rec.buildingLod = null;
        tilesGroup.add(rec.group);
        queue.shift();
      }

      if (performance.now() - t0 >= BUDGET_MS) break;
    }
  }

  /** Pre-build the immediate 3x3 start tiles synchronously during initial loading screen. */
  async function preloadStart(cx, cz, onProgress) {
    const { tx: ctx, tz: ctz } = tileCoords(cx, cz);
    const list = [];
    for (const [key, meta] of tileIndex.entries()) {
      const dist = Math.max(Math.abs(meta.tx - ctx), Math.abs(meta.tz - ctz));
      if (dist <= 2) list.push({ key, meta, dist });
    }
    list.sort((a, b) => a.dist - b.dist);
    let done = 0;
    await Promise.all(
      list.map(async ({ key, meta, dist }) => {
        const rec = ensureTileRecord(key, meta);
        rec.desiredLod = dist <= NEAR_DIST ? 'near' : 'far';
        try {
          const r = await fetch(`./data/tiles/t_${meta.tx}_${meta.tz}.json`);
          rec.data = r.ok ? await r.json() : { roads: [], buildings: [], trees: [], streams: [], fences: [] };
        } catch {
          rec.data = { roads: [], buildings: [], trees: [], streams: [], fences: [] };
        }
        rec.fetching = false;
        const g = new THREE.Group();
        g.name = `tile_${key}_${rec.desiredLod}`;
        g.add(terrain.createTileMesh(meta.tx, meta.tz, rec.desiredLod));
        const rg = buildRoadsForTile(rec.data.roads, terrain, roadMats, rec.desiredLod);
        if (rg.children.length > 0) g.add(rg);
        const bg = buildBuildingsForTile(rec.data.buildings, terrain, buildingMats, rec.desiredLod);
        if (bg.children.length > 0) g.add(bg);
        const ng = buildStreamsForTile(rec.data, terrain, natureAssets, rec.desiredLod);
        if (ng.children.length > 0) g.add(ng);
        rec.group = g;
        rec.activeLod = rec.desiredLod;
        rec.buildingLod = null;
        tilesGroup.add(g);
        done++;
        if (onProgress) onProgress(done / Math.max(1, list.length));
      })
    );
  }

  function getStats() {
    let nearTiles = 0;
    let farTiles = 0;
    for (const rec of state.values()) {
      if (rec.activeLod === 'near') nearTiles++;
      else if (rec.activeLod === 'far') farTiles++;
    }
    return {
      totalTiles: tileIndex.size,
      loadedTiles: nearTiles + farTiles,
      nearTiles,
      farTiles,
      queueLength: queue.length,
    };
  }

  return {
    update,
    preloadStart,
    getStats,
    buildingMats,
    natureAssets,
  };
}
