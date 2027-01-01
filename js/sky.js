import * as THREE from 'three';

/**
 * Sky dome (D3D11-safe short shader), drifting Racha mountain clouds,
 * night starfield, moon disc, texel-snapped directional shadow light,
 * hemisphere light, mountain fog, and `getNightFactor()` for lamps/windows/cars/sound.
 */
export function createSkySystem(scene) {
  const skyGeo = new THREE.SphereGeometry(2800, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#2a68b4') },
      uMidColor: { value: new THREE.Color('#79b2df') },
      uHorizonColor: { value: new THREE.Color('#dbe8f1') },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, -0.5).normalize() },
      uSunColor: { value: new THREE.Color('#fff5d6') },
      uSunIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
        vec3 nd = normalize(vDir);
        vec3 sd = normalize(uSunDir);
        float sunDot = max(dot(nd, sd), 0.0);
        float halo = pow(sunDot, 16.0) * 0.28 * uSunIntensity;
        float disc = smoothstep(0.9990, 0.9996, sunDot) * 1.4 * uSunIntensity;
        col += uSunColor * (halo + disc);
        // Subtle moon disc opposite the sun
        float moonDot = max(dot(nd, -sd), 0.0);
        float moonDisc = smoothstep(0.9991, 0.9995, moonDot) * (1.0 - uSunIntensity) * 1.1;
        col += vec3(0.86, 0.91, 1.0) * moonDisc;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  // Night starfield (~650 stars across upper hemisphere)
  const starCount = 650;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const u = Math.random() * 0.9 + 0.1; // above horizon
    const r = Math.sqrt(1 - u * u);
    starPos[i * 3 + 0] = r * Math.cos(theta) * 2600;
    starPos[i * 3 + 1] = u * 2600;
    starPos[i * 3 + 2] = r * Math.sin(theta) * 2600;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: '#e8f0ff',
    size: 7.5,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = -9;
  scene.add(stars);

  // Soft wispy mountain cloud layer (radial-gradient canvas sprites — zero hard ovals!)
  const cc = document.createElement('canvas');
  cc.width = 256;
  cc.height = 128;
  const cctx = cc.getContext('2d');
  for (const [cx, cy, rx, ry, a] of [[128, 68, 95, 42, 0.34], [85, 76, 62, 32, 0.28], [172, 74, 66, 30, 0.26], [122, 48, 54, 30, 0.22]]) {
    const rg = cctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    rg.addColorStop(0, `rgba(255,255,255,${a})`);
    rg.addColorStop(0.55, `rgba(248,252,255,${a * 0.45})`);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    cctx.save();
    cctx.translate(cx, cy);
    cctx.scale(1, ry / rx);
    cctx.translate(-cx, -cy);
    cctx.fillStyle = rg;
    cctx.beginPath();
    cctx.arc(cx, cy, rx, 0, Math.PI * 2);
    cctx.fill();
    cctx.restore();
  }
  const cloudTex = new THREE.CanvasTexture(cc);
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  const cloudGeo = new THREE.PlaneGeometry(1, 1);
  cloudGeo.rotateX(Math.PI * 0.5);
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex,
    color: '#ffffff',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  const CLOUD_PUFFS = 26;
  const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUD_PUFFS);
  clouds.frustumCulled = false;
  const cloudSeeds = [];
  const dummy = new THREE.Object3D();
  for (let c = 0; c < CLOUD_PUFFS; c++) {
    cloudSeeds.push({
      x: (Math.random() - 0.5) * 3200,
      y: 1460 + Math.random() * 240,
      z: (Math.random() - 0.5) * 3200,
      sx: 380 + Math.random() * 280,
      sy: 1,
      sz: 180 + Math.random() * 140,
      spd: 3.5 + (c % 5) * 1.2,
    });
  }
  scene.add(clouds);

  const hemiLight = new THREE.HemisphereLight('#a8ceff', '#4b593c', 0.88);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#fff2d6', 2.2);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  const SHADOW_EXT = 145;
  sunLight.shadow.camera.left = -SHADOW_EXT;
  sunLight.shadow.camera.right = SHADOW_EXT;
  sunLight.shadow.camera.top = SHADOW_EXT;
  sunLight.shadow.camera.bottom = -SHADOW_EXT;
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 650;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.06;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const fillLight = new THREE.DirectionalLight('#7ea7d8', 0.36);
  scene.add(fillLight);

  const fog = new THREE.FogExp2('#c9dce8', 0.00044);
  scene.fog = fog;

  let currentHour = 10.8;
  let nightFactor = 0.0;
  let cloudTime = 0;
  const sunDir = new THREE.Vector3(0.4, 0.7, -0.5).normalize();

  function applyColorLerp(target, aHex, bHex, t) {
    target.set(aHex).lerp(new THREE.Color(bHex), t);
  }

  function setTimeOfDay(hour) {
    currentHour = ((hour % 24) + 24) % 24;
    const phase = ((currentHour - 6.0) / 14.0) * Math.PI;
    const elev = Math.sin(phase);
    const azim = ((currentHour - 6.0) / 14.0) * Math.PI - Math.PI * 0.5;

    const elevClamp = Math.max(-0.4, elev);
    const cosE = Math.cos(Math.asin(Math.max(-1, Math.min(1, elevClamp))));
    sunDir.set(Math.sin(azim) * cosE, elevClamp, Math.cos(azim) * cosE * 0.65).normalize();
    skyMat.uniforms.uSunDir.value.copy(sunDir);

    const dayFactor = THREE.MathUtils.smoothstep(elev, -0.06, 0.25);
    nightFactor = 1.0 - THREE.MathUtils.smoothstep(elev, -0.08, 0.14);
    const golden =
      THREE.MathUtils.smoothstep(elev, -0.08, 0.08) *
      (1.0 - THREE.MathUtils.smoothstep(elev, 0.08, 0.38));

    const top = skyMat.uniforms.uTopColor.value;
    const mid = skyMat.uniforms.uMidColor.value;
    const hor = skyMat.uniforms.uHorizonColor.value;

    applyColorLerp(top, '#080e20', '#2a68b4', dayFactor);
    top.lerp(new THREE.Color('#273a6e'), golden * 0.45);
    applyColorLerp(mid, '#111b32', '#79b2df', dayFactor);
    mid.lerp(new THREE.Color('#cc7a5e'), golden * 0.55);
    applyColorLerp(hor, '#162134', '#dbe8f1', dayFactor);
    hor.lerp(new THREE.Color('#f4a66a'), golden * 0.78);

    skyMat.uniforms.uSunColor.value
      .set('#ffbc75')
      .lerp(new THREE.Color('#fff6dd'), THREE.MathUtils.smoothstep(elev, 0.05, 0.45));
    skyMat.uniforms.uSunIntensity.value = THREE.MathUtils.smoothstep(elev, -0.04, 0.14);

    starMat.opacity = Math.max(0, (nightFactor - 0.15) * 1.15);
    cloudMat.color.set('#34425c').lerp(new THREE.Color('#ffffff'), dayFactor).lerp(new THREE.Color('#f7b589'), golden * 0.65);
    cloudMat.opacity = THREE.MathUtils.lerp(0.24, 0.58, dayFactor);

    if (elev > 0.0) {
      sunLight.intensity = THREE.MathUtils.lerp(0.55, 2.38, THREE.MathUtils.smoothstep(elev, 0.0, 0.4));
      sunLight.color
        .set('#ffaa66')
        .lerp(new THREE.Color('#fff4dc'), THREE.MathUtils.smoothstep(elev, 0.05, 0.42));
      hemiLight.intensity = THREE.MathUtils.lerp(0.4, 0.9, dayFactor);
      hemiLight.color.set('#f0c8a8').lerp(new THREE.Color('#aed2ff'), THREE.MathUtils.smoothstep(elev, 0.05, 0.35));
      hemiLight.groundColor.set('#3d4234').lerp(new THREE.Color('#4f6340'), dayFactor);
      fillLight.intensity = 0.38 * dayFactor;
    } else {
      // Brighter cool moonlight so roads, trees & silhouettes remain readable at night
      sunLight.intensity = 0.85;
      sunLight.color.set('#a8c4ef');
      hemiLight.intensity = 0.62;
      hemiLight.color.set('#6b8ec2');
      hemiLight.groundColor.set('#2b332c');
      fillLight.intensity = 0.28;
    }

    fog.color.copy(hor);
    fog.density = THREE.MathUtils.lerp(0.0006, 0.00041, dayFactor);
  }

  const snapStep = (SHADOW_EXT * 2) / 2048;

  function update(anchorPos, dt = 0.016) {
    cloudTime += dt;
    skyMesh.position.copy(anchorPos);
    stars.position.copy(anchorPos);

    for (let i = 0; i < CLOUD_PUFFS; i++) {
      const c = cloudSeeds[i];
      const wx = ((c.x + cloudTime * c.spd + 1600) % 3200) - 1600;
      dummy.position.set(wx, c.y, c.z);
      dummy.scale.set(c.sx, c.sy, c.sz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      clouds.setMatrixAt(i, dummy.matrix);
    }
    clouds.instanceMatrix.needsUpdate = true;

    const tx = Math.round(anchorPos.x / snapStep) * snapStep;
    const tz = Math.round(anchorPos.z / snapStep) * snapStep;
    const ty = anchorPos.y;
    sunLight.target.position.set(tx, ty, tz);
    sunLight.target.updateMatrixWorld();

    const lightDir =
      sunDir.y >= -0.01
        ? sunDir
        : new THREE.Vector3(-sunDir.x, Math.max(0.38, -sunDir.y), -sunDir.z).normalize();
    sunLight.position.set(tx + lightDir.x * 260, ty + Math.max(90, lightDir.y * 260), tz + lightDir.z * 260);
    fillLight.position.set(tx - lightDir.x * 160, ty + 110, tz - lightDir.z * 160);
  }

  setTimeOfDay(currentHour);

  return {
    setTimeOfDay,
    getTimeOfDay: () => currentHour,
    getNightFactor: () => nightFactor,
    update,
    sunLight,
    hemiLight,
    fog,
  };
}
