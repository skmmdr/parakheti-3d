import * as THREE from 'three';
import { ll, parseStartFromURL } from './geo.js';
import { loadTerrainSystem } from './terrain.js';
import { createSkySystem } from './sky.js';
import { createTileManager } from './tiles.js';
import { buildGlobalForestAndGrass } from './nature.js';
import { createPropsSystem } from './props.js';
import { createCarsSystem } from './cars.js';
import { createPeopleAndDogs } from './people.js';
import { createSoundSystem } from './sound.js';
import { buildAllLandmarks } from './landmarks/index.js';
import { createController } from './bike.js';
import { createUI } from './ui.js';

const loadingEl = document.getElementById('loading');
const loadingFill = document.getElementById('loading-fill');
const loadingStatus = document.getElementById('loading-status');

function setProgress(pct, msg) {
  loadingFill.style.width = `${Math.round(pct * 100)}%`;
  if (msg) loadingStatus.textContent = msg;
}

async function init() {
  setProgress(0.08, 'მეტამონაცემების ჩატვირთვა…');
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.12, 4200);

  const [manifest, terrain] = await Promise.all([
    fetch('./data/manifest.json').then((r) => r.json()),
    loadTerrainSystem(),
  ]);
  setProgress(0.28, 'ცისა და განათების მომზადება…');

  const sky = createSkySystem(scene);
  const tileManager = createTileManager(scene, terrain, manifest);
  const controller = createController(camera, scene, terrain, manifest, canvas);

  // Stage B: global instanced forest + grass + props + cars + people + dogs + sound
  setProgress(0.42, 'ტყის, ღობეების და სოფლის დეტალების აგება…');
  const [forest, props] = await Promise.all([
    buildGlobalForestAndGrass(scene, terrain, tileManager.natureAssets, manifest),
    createPropsSystem(scene, terrain, manifest),
  ]);
  const cars = createCarsSystem(scene, terrain, manifest, props.parkedCars);
  const people = createPeopleAndDogs(scene, terrain, manifest);
  const sound = createSoundSystem(manifest);

  // Stage C: 10 hand-crafted Parakheti landmarks with close/far LOD
  setProgress(0.56, 'ფარახეთის 10 ნამდვილი ადგილის აგება…');
  const landmarks = buildAllLandmarks(scene, terrain, manifest, tileManager.buildingMats);

  // Parse ?at=lon,lat,heading or default to Parakheti center snapped to 1st Street
  const defaultStart = manifest.start || { lon: 43.3378, lat: 42.5498, heading: 0 };
  const start = parseStartFromURL(defaultStart);
  controller.teleport(start.lon, start.lat, start.heading, 'bike', !start.fromUrl);

  const sp = ll(controller.getState().lon, controller.getState().lat);
  setProgress(0.65, 'ფარახეთის ფილების აგება…');
  await tileManager.preloadStart(sp.x, sp.z, (frac) => {
    setProgress(0.65 + frac * 0.32, `ფილები: ${Math.round(frac * 100)}%`);
  });

  const ui = createUI(manifest, terrain, controller, sky, sound);

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });

  let lastTime = performance.now();
  let fpsSmooth = 60;
  let lastStats = {
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    fps: 60,
    ...tileManager.getStats(),
  };

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    fpsSmooth = fpsSmooth * 0.92 + (1 / dt) * 0.08;

    controller.update(dt);
    const anchor = controller.getPosition();
    const st = controller.getState();
    sky.update(anchor, dt);
    const night = sky.getNightFactor();

    tileManager.update(anchor, dt);
    tileManager.buildingMats.updateNightGlow(night);
    props.updateNightGlow(night);
    landmarks.updateNightGlow(night);
    landmarks.update(camera);
    forest.updateGrass(anchor.x, anchor.z);
    cars.update(dt, anchor, night);
    people.update(dt);
    sound.update(dt, st, night);

    renderer.render(scene, camera);

    const tStats = tileManager.getStats();
    lastStats = {
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      fps: fpsSmooth,
      ...tStats,
      ...st,
      landmarksCount: landmarks.count,
      totalTrees: forest.totalTrees,
      timeOfDay: sky.getTimeOfDay(),
      nightFactor: night,
    };
    ui.update(dt, lastStats);
  }

  window.__PARAKHETI_DEBUG__ = {
    getStats: () => ({ ...lastStats }),
    teleport: (lon, lat, heading = 0, mode = null) => {
      controller.teleport(lon, lat, heading, mode, false);
      sky.update(controller.getPosition(), 0.016);
      tileManager.update(controller.getPosition(), 0.016);
      landmarks.update(camera);
      forest.updateGrass(controller.getPosition().x, controller.getPosition().z);
      renderer.render(scene, camera);
      return controller.getState();
    },
    setMode: (mode) => {
      controller.setMode(mode);
      return controller.getMode();
    },
    setTimeOfDay: (hour) => {
      sky.setTimeOfDay(hour);
      ui.setTimeOfDayUI(hour);
      return sky.getTimeOfDay();
    },
    getInfo: () => ({
      region: manifest.id,
      stats: manifest.stats,
      landmarks: manifest.landmarks,
      exits: manifest.exits,
      elevationRange: [terrain.minY, terrain.maxY],
    }),
  };

  setProgress(1.0, 'მზადაა!');
  requestAnimationFrame(frame);
  setTimeout(() => {
    loadingEl.classList.add('fade-out');
    setTimeout(() => loadingEl.remove(), 500);
  }, 180);
}

init().catch((err) => {
  console.error('Parakheti init failed:', err);
  loadingStatus.textContent = 'შეცდომა ჩატვირთვისას: ' + err.message;
});
