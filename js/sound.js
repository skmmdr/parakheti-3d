/**
 * 100% procedural WebAudio soundscape for Parakheti 3D (zero external fetches).
 * - Wind rushing (speed + altitude responsive)
 * - Surface-aware bicycle tire roll (asphalt vs gravel/dirt vs grass)
 * - Spatial mountain stream rushing sound
 * - Daytime Caucasian forest birdsong / nighttime rhythmic crickets
 * - Dual-partial metallic bicycle bell chime (B key or HUD button)
 */
export function createSoundSystem(manifest) {
  let ctx = null;
  let masterGain = null;
  let windGain = null;
  let windFilter = null;
  let tireGain = null;
  let tireFilter = null;
  let streamGain = null;
  let muted = true; // Starts muted cleanly until user clicks 🔊 or presses M / first unlock
  let initialized = false;
  let chirpTimer = 1.2;
  let cricketTimer = 0.2;

  const streamPts = [];
  for (const s of manifest.streamsOverview || []) {
    for (const p of s.pts || []) streamPts.push(p);
  }
  const roadSegs = [];
  for (const r of manifest.roadsOverview || []) {
    const pts = r.pts || [];
    for (let i = 0; i < pts.length - 1; i++) {
      roadSegs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r.surface || 'gravel']);
    }
  }

  function ensureAudio() {
    if (initialized) {
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 0.72;
    masterGain.connect(ctx.destination);

    // 2-second looped white noise buffer for wind, tires, and stream
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;

    // Wind
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 320;
    windFilter.Q.value = 0.9;
    windGain = ctx.createGain();
    windGain.gain.value = 0.04;
    windSrc.connect(windFilter).connect(windGain).connect(masterGain);
    windSrc.start();

    // Tire roll
    const tireSrc = ctx.createBufferSource();
    tireSrc.buffer = buf;
    tireSrc.loop = true;
    tireFilter = ctx.createBiquadFilter();
    tireFilter.type = 'bandpass';
    tireFilter.frequency.value = 500;
    tireFilter.Q.value = 1.4;
    tireGain = ctx.createGain();
    tireGain.gain.value = 0;
    tireSrc.connect(tireFilter).connect(tireGain).connect(masterGain);
    tireSrc.start();

    // Mountain stream
    const stSrc = ctx.createBufferSource();
    stSrc.buffer = buf;
    stSrc.loop = true;
    const stFilter = ctx.createBiquadFilter();
    stFilter.type = 'lowpass';
    stFilter.frequency.value = 950;
    streamGain = ctx.createGain();
    streamGain.gain.value = 0;
    stSrc.connect(stFilter).connect(streamGain).connect(masterGain);
    stSrc.start();

    initialized = true;
  }

  function toggleMute() {
    ensureAudio();
    muted = !muted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.06);
    }
    return muted;
  }

  function ringBell() {
    ensureAudio();
    if (!ctx) return;
    if (muted) {
      muted = false;
      masterGain.gain.setTargetAtTime(0.72, ctx.currentTime, 0.02);
    }
    const now = ctx.currentTime;
    const partials = [
      { f: 1860, a: 0.22, d: 1.05 },
      { f: 3790, a: 0.14, d: 0.72 },
      { f: 5620, a: 0.05, d: 0.35 },
    ];
    for (const strike of [0, 0.11]) {
      for (const p of partials) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.f, now + strike);
        g.gain.setValueAtTime(0.0001, now + strike);
        g.gain.exponentialRampToValueAtTime(p.a, now + strike + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + strike + p.d);
        osc.connect(g).connect(masterGain);
        osc.start(now + strike);
        osc.stop(now + strike + p.d + 0.05);
      }
    }
  }

  function playBirdChirp() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const base = 2100 + Math.random() * 1400;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * (1.28 + Math.random() * 0.2), now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g).connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  function playCricketPulse() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(4200 + Math.random() * 250, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.012, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(g).connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  function nearestSurface(x, z) {
    let bestD = 3.6;
    let surf = 'grass';
    for (const [ax, az, bx, bz, s] of roadSegs) {
      const vx = bx - ax, vz = bz - az;
      const len2 = vx * vx + vz * vz + 1e-6;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / len2));
      const d = Math.hypot(x - (ax + vx * t), z - (az + vz * t));
      if (d < bestD) {
        bestD = d;
        surf = s;
      }
    }
    return surf;
  }

  let envTimer = 0;
  function update(dt, st, nightFactor) {
    if (!initialized || muted || !ctx) return;
    envTimer += dt;
    if (envTimer >= 0.08) {
      envTimer = 0;
      const spdMs = st.speedKmh / 3.6;
      const altBoost = st.mode === 'fly' ? Math.min(0.18, (st.altitudeM - st.elevationM) * 0.0014) : 0;
      windFilter.frequency.setTargetAtTime(240 + spdMs * 38 + altBoost * 600, ctx.currentTime, 0.12);
      windGain.gain.setTargetAtTime(Math.min(0.24, 0.028 + spdMs * 0.011 + altBoost), ctx.currentTime, 0.12);

      if (st.mode === 'bike' && st.speedKmh > 0.6) {
        const surf = nearestSurface(st.x, st.z);
        if (surf === 'asphalt') {
          tireFilter.frequency.setTargetAtTime(260 + spdMs * 24, ctx.currentTime, 0.08);
          tireGain.gain.setTargetAtTime(Math.min(0.1, spdMs * 0.007), ctx.currentTime, 0.08);
        } else if (surf === 'grass') {
          tireFilter.frequency.setTargetAtTime(620 + spdMs * 28, ctx.currentTime, 0.08);
          tireGain.gain.setTargetAtTime(Math.min(0.11, spdMs * 0.009), ctx.currentTime, 0.08);
        } else {
          // gravel / dirt / unpaved crunch
          tireFilter.frequency.setTargetAtTime(980 + Math.random() * 240, ctx.currentTime, 0.05);
          tireGain.gain.setTargetAtTime(Math.min(0.15, spdMs * 0.014), ctx.currentTime, 0.06);
        }
      } else {
        tireGain.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
      }

      // Stream proximity
      let minStreamD = Infinity;
      for (const [sx, sz] of streamPts) {
        const d = Math.hypot(st.x - sx, st.z - sz);
        if (d < minStreamD) minStreamD = d;
      }
      const sVol = minStreamD < 140 ? 0.14 * Math.pow(1 - minStreamD / 140, 1.8) : 0;
      streamGain.gain.setTargetAtTime(sVol, ctx.currentTime, 0.18);
    }

    if (nightFactor < 0.45) {
      chirpTimer -= dt;
      if (chirpTimer <= 0) {
        playBirdChirp();
        chirpTimer = 1.6 + Math.random() * 3.8;
      }
    } else {
      cricketTimer -= dt;
      if (cricketTimer <= 0) {
        playCricketPulse();
        cricketTimer = 0.22 + (Math.random() < 0.35 ? 0.55 : 0.08);
      }
    }
  }

  return {
    toggleMute,
    isMuted: () => muted,
    ringBell,
    update,
  };
}
