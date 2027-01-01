import { ll, xzToLL } from './geo.js';

/**
 * UI bindings: Georgian/English search, interactive Canvas minimap (click to teleport),
 * mode toggle, time-of-day slider, telemetry, perf overlay, mobile touch controls.
 */
export function createUI(manifest, terrain, controller, sky, sound) {
  const elSearch = document.getElementById('search-input');
  const elResults = document.getElementById('search-results');
  const elLocName = document.getElementById('loc-name');
  const elLocCoords = document.getElementById('loc-coords');
  const elBtnBike = document.getElementById('btn-bike');
  const elBtnFly = document.getElementById('btn-fly');
  const elBtnReset = document.getElementById('btn-reset');
  const elBtnBell = document.getElementById('btn-bell');
  const elBtnSound = document.getElementById('btn-sound');
  const elBtnPerf = document.getElementById('btn-perf');
  const elPerfBox = document.getElementById('perf-box');
  const elTodSlider = document.getElementById('tod-slider');
  const elTodLabel = document.getElementById('tod-label');
  const elTodIcon = document.getElementById('tod-icon');
  const elSpeed = document.getElementById('tel-speed');
  const elSlope = document.getElementById('tel-slope');
  const elAlt = document.getElementById('tel-alt');
  const elHint = document.getElementById('controls-hint');
  const mmCanvas = document.getElementById('minimap');
  const mmCtx = mmCanvas.getContext('2d');

  // Search index: 10 landmarks + streets
  const searchItems = manifest.search || [];

  function renderResults(query) {
    const q = query.trim().toLowerCase();
    const list = q
      ? searchItems.filter(
          (item) =>
            (item.name || '').toLowerCase().includes(q) ||
            (item.en || '').toLowerCase().includes(q) ||
            (item.kind || '').toLowerCase().includes(q)
        )
      : searchItems.slice(0, 12);

    elResults.innerHTML = '';
    if (list.length === 0) {
      elResults.classList.add('hidden');
      return;
    }
    for (const item of list.slice(0, 12)) {
      const row = document.createElement('div');
      row.className = 'search-item';
      row.innerHTML = `<span>${item.name}</span><span class="search-item-type">${item.kindLabel || item.kind || ''}</span>`;
      row.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const tLon = item.viewLon ?? item.lon;
        const tLat = item.viewLat ?? item.lat;
        controller.teleport(tLon, tLat, item.heading || 0, item.mode || null, item.kind === 'street');
        elLocName.textContent = item.name;
        elResults.classList.add('hidden');
        elSearch.blur();
      });
      elResults.appendChild(row);
    }
    elResults.classList.remove('hidden');
  }

  elSearch.addEventListener('focus', () => renderResults(elSearch.value));
  elSearch.addEventListener('input', () => renderResults(elSearch.value));
  elSearch.addEventListener('blur', () => {
    setTimeout(() => elResults.classList.add('hidden'), 140);
  });

  // Mode buttons
  function syncModeButtons() {
    const isBike = controller.getMode() === 'bike';
    elBtnBike.classList.toggle('active', isBike);
    elBtnFly.classList.toggle('active', !isBike);
    elHint.textContent = isBike
      ? 'W/S/A/D ან ისრები · მაუსით მიმოხილვა · F ფრენა · R გზაზე'
      : 'W/S/A/D · E/Space ზევით · Q/Shift ქვევით · ბორბალი სიჩქარე · F ველო';
  }
  elBtnBike.addEventListener('click', () => {
    controller.setMode('bike');
    syncModeButtons();
  });
  elBtnFly.addEventListener('click', () => {
    controller.setMode('fly');
    syncModeButtons();
  });
  elBtnReset.addEventListener('click', () => controller.snapToNearestRoad());

  function syncSoundBtn() {
    if (!sound || !elBtnSound) return;
    elBtnSound.textContent = sound.isMuted() ? '🔇' : '🔊';
    elBtnSound.classList.toggle('active', !sound.isMuted());
  }
  if (elBtnSound && sound) {
    elBtnSound.addEventListener('click', () => {
      sound.toggleMute();
      syncSoundBtn();
    });
  }
  if (elBtnBell && sound) {
    elBtnBell.addEventListener('click', () => {
      sound.ringBell();
      syncSoundBtn();
    });
  }

  // Perf toggle
  let showPerf = false;
  function togglePerf() {
    showPerf = !showPerf;
    elPerfBox.classList.toggle('hidden', !showPerf);
    elBtnPerf.classList.toggle('active', showPerf);
  }
  elBtnPerf.addEventListener('click', togglePerf);
  window.addEventListener('keydown', (e) => {
    if (document.activeElement?.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (k === 'p') togglePerf();
    if (k === 'm' && sound) { sound.toggleMute(); syncSoundBtn(); }
    if (k === 'b' && sound) { sound.ringBell(); syncSoundBtn(); }
  });

  // Time-of-day slider
  function syncTodUI(hour) {
    const h = Math.floor(hour) % 24;
    const m = Math.floor((hour - Math.floor(hour)) * 60);
    elTodLabel.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    elTodIcon.textContent = hour >= 6 && hour < 19.5 ? (hour > 17 || hour < 7.5 ? '🌅' : '☀️') : '🌙';
  }
  elTodSlider.addEventListener('input', () => {
    const h = Number(elTodSlider.value);
    sky.setTimeOfDay(h);
    syncTodUI(h);
  });
  syncTodUI(Number(elTodSlider.value));

  // Touch buttons
  for (const btn of document.querySelectorAll('[data-act]')) {
    const act = btn.dataset.act;
    const start = (e) => {
      e.preventDefault();
      controller.setTouch(act, true);
      syncModeButtons();
    };
    const end = (e) => {
      e.preventDefault();
      controller.setTouch(act, false);
    };
    btn.addEventListener('pointerdown', start);
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('pointerleave', end);
  }

  // Minimap static background pre-render
  const MM_SIZE = 176;
  const MM_RANGE = 1150; // ±1150 m covers entire Parakheti contour cleanly
  const mmBg = document.createElement('canvas');
  mmBg.width = MM_SIZE;
  mmBg.height = MM_SIZE;
  const bCtx = mmBg.getContext('2d');

  const toMM = (wx, wz) => [
    ((wx + MM_RANGE) / (MM_RANGE * 2)) * MM_SIZE,
    ((wz + MM_RANGE) / (MM_RANGE * 2)) * MM_SIZE,
  ];
  const fromMM = (mx, my) => [
    (mx / MM_SIZE) * (MM_RANGE * 2) - MM_RANGE,
    (my / MM_SIZE) * (MM_RANGE * 2) - MM_RANGE,
  ];

  // Draw Sentinel-2 backdrop clipped slightly darker for crisp road/landmark contrast
  bCtx.fillStyle = '#18241e';
  bCtx.fillRect(0, 0, MM_SIZE, MM_SIZE);
  const s2Img = new Image();
  s2Img.src = './tex/ground_s2.jpg';
  s2Img.onload = () => paintMinimapBg();

  function paintMinimapBg() {
    bCtx.clearRect(0, 0, MM_SIZE, MM_SIZE);
    if (s2Img.complete && s2Img.naturalWidth > 0) {
      const m = terrain.meta;
      const [sx0, sy0] = toMM(m.minX, m.minZ);
      const [sx1, sy1] = toMM(m.maxX, m.maxZ);
      bCtx.drawImage(s2Img, sx0, sy0, sx1 - sx0, sy1 - sy0);
      bCtx.fillStyle = 'rgba(12,18,16,0.34)';
      bCtx.fillRect(0, 0, MM_SIZE, MM_SIZE);
    }

    // Contour outline
    if (terrain.outlineXZ && terrain.outlineXZ.length > 2) {
      bCtx.beginPath();
      terrain.outlineXZ.forEach(([ox, oz], idx) => {
        const [mx, my] = toMM(ox, oz);
        if (idx === 0) bCtx.moveTo(mx, my);
        else bCtx.lineTo(mx, my);
      });
      bCtx.closePath();
      bCtx.strokeStyle = 'rgba(130, 224, 140, 0.72)';
      bCtx.lineWidth = 1.4;
      bCtx.stroke();
    }

    // Streams
    bCtx.strokeStyle = 'rgba(90, 185, 220, 0.85)';
    bCtx.lineWidth = 1.2;
    for (const st of manifest.streamsOverview || []) {
      if (!st.pts || st.pts.length < 2) continue;
      bCtx.beginPath();
      st.pts.forEach(([sx, sz], idx) => {
        const [mx, my] = toMM(sx, sz);
        if (idx === 0) bCtx.moveTo(mx, my);
        else bCtx.lineTo(mx, my);
      });
      bCtx.stroke();
    }

    // Roads
    for (const r of manifest.roadsOverview || []) {
      if (!r.pts || r.pts.length < 2) continue;
      bCtx.beginPath();
      r.pts.forEach(([rx, rz], idx) => {
        const [mx, my] = toMM(rx, rz);
        if (idx === 0) bCtx.moveTo(mx, my);
        else bCtx.lineTo(mx, my);
      });
      bCtx.strokeStyle = r.surface === 'asphalt' ? '#f0ede2' : 'rgba(218, 198, 165, 0.72)';
      bCtx.lineWidth = r.cls === 'tertiary' ? 2.0 : r.surface === 'asphalt' ? 1.4 : 0.9;
      bCtx.stroke();
    }

    // Buildings
    bCtx.fillStyle = 'rgba(245, 210, 160, 0.9)';
    for (const b of manifest.buildingsOverview || []) {
      const p = b.poly;
      if (!p || p.length < 3) continue;
      bCtx.beginPath();
      p.forEach(([bx, bz], idx) => {
        const [mx, my] = toMM(bx, bz);
        if (idx === 0) bCtx.moveTo(mx, my);
        else bCtx.lineTo(mx, my);
      });
      bCtx.closePath();
      bCtx.fill();
    }

    // Landmark pins
    for (const lm of manifest.landmarks || []) {
      const p = ll(lm.lon, lm.lat);
      const [mx, my] = toMM(p.x, p.z);
      bCtx.fillStyle = lm.kind === 'church' ? '#ffd166' : '#74e888';
      bCtx.beginPath();
      bCtx.arc(mx, my, 2.7, 0, Math.PI * 2);
      bCtx.fill();
    }
  }
  paintMinimapBg();

  mmCanvas.addEventListener('pointerdown', (e) => {
    const rect = mmCanvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * MM_SIZE;
    const my = ((e.clientY - rect.top) / rect.height) * MM_SIZE;
    const [wx, wz] = fromMM(mx, my);
    const { lon, lat } = xzToLL(wx, wz);
    controller.teleport(lon, lat, controller.getState().heading, null, true);
  });

  let uiTimer = 0;
  function update(dt, stats) {
    uiTimer += dt;
    if (uiTimer < 0.08) return;
    uiTimer = 0;

    syncModeButtons();
    const st = controller.getState();
    elSpeed.textContent = Math.round(st.speedKmh);
    elSlope.textContent = `${st.slopePct >= 0 ? '+' : ''}${st.slopePct.toFixed(1)}%`;
    elAlt.textContent = Math.round(st.elevationM);
    elLocCoords.textContent = `${st.lon.toFixed(4)}, ${st.lat.toFixed(4)}`;

    // Nearest landmark label when within 120 m
    let nearestLabel = 'ფარახეთი';
    let bestD = 120;
    for (const lm of manifest.landmarks || []) {
      const p = ll(lm.lon, lm.lat);
      const d = Math.hypot(st.x - p.x, st.z - p.z);
      if (d < bestD) {
        bestD = d;
        nearestLabel = lm.name;
      }
    }
    elLocName.textContent = nearestLabel;

    // Redraw minimap marker
    mmCtx.clearRect(0, 0, MM_SIZE, MM_SIZE);
    mmCtx.drawImage(mmBg, 0, 0);
    const [px, py] = toMM(st.x, st.z);
    const hRad = (st.heading * Math.PI) / 180;
    mmCtx.save();
    mmCtx.translate(px, py);
    mmCtx.rotate(hRad);
    mmCtx.fillStyle = st.mode === 'fly' ? '#6de0ff' : '#ff5f52';
    mmCtx.beginPath();
    mmCtx.moveTo(0, -6.5);
    mmCtx.lineTo(4.5, 5.0);
    mmCtx.lineTo(0, 2.5);
    mmCtx.lineTo(-4.5, 5.0);
    mmCtx.closePath();
    mmCtx.fill();
    mmCtx.strokeStyle = '#ffffff';
    mmCtx.lineWidth = 1.0;
    mmCtx.stroke();
    mmCtx.restore();

    if (showPerf && stats) {
      elPerfBox.textContent =
        `FPS: ${stats.fps.toFixed(0)}\n` +
        `Draw calls: ${stats.drawCalls} / 450\n` +
        `Triangles: ${(stats.triangles / 1000).toFixed(1)}k / 2200k\n` +
        `Tiles: ${stats.nearTiles} near, ${stats.farTiles} far (q:${stats.queueLength})\n` +
        `Geom: ${stats.geometries} · Tex: ${stats.textures}`;
    }
  }

  return {
    update,
    setTimeOfDayUI(hour) {
      elTodSlider.value = String(hour);
      syncTodUI(hour);
    },
  };
}
