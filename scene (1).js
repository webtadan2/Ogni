// 3D-сцена ЖК «Огни». Three.js r149 подключён обычным script (UMD, build/three.min.js),
// поэтому сайт работает и по двойному клику на index.html (file://), без ES-модулей.
// Вся геометрия и текстуры строятся кодом; повторы — InstancedMesh.
// Если THREE не загрузился или WebGL недоступен, остаётся SVG-дом из app.js.
(function () {
  'use strict';
  if (!window.THREE) return;

  const HERO = window.OGNI_HERO;
  const DATA = window.OGNI_DATA;
  const container = document.getElementById('scene3d');
  const svg = document.getElementById('house');
  const hint = document.getElementById('scene-hint');
  const actions = document.getElementById('scene-actions');
  const actionsTitle = document.getElementById('scene-actions-title');
  const actionPlan = document.getElementById('scene-action-plan');
  const actionRequest = document.getElementById('scene-action-request');
  if (!HERO || !DATA || !container) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900;

  function webglAvailable() {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) {
      return false;
    }
  }
  if (!webglAvailable()) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    return;
  }

  // r149: цвета в sRGB, как в новых версиях Three.js
  if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;

  window.OGNI_3D_ACTIVE = true;
  svg.style.display = 'none';
  container.hidden = false;
  if (hint) hint.hidden = false;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = 'pan-y'; // вертикальный свайп скроллит страницу

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xD3B787, 95, 215);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  const BASE_TARGET = new THREE.Vector3(0, 12, 3);
  const curTarget = BASE_TARGET.clone();
  let curRadius = 50;
  let focusPos = null;
  const focusTmp = new THREE.Vector3();

  /* ---------- Вспомогательные ---------- */

  function seededRand(seed) {
    let s = seed;
    return function () {
      s |= 0;
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rand = seededRand(2026);

  const dummy = new THREE.Object3D();
  function setInstance(mesh, i, x, y, z, sx, sy, sz, ry, rz) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, ry || 0, rz || 0);
    dummy.scale.set(sx || 1, sy || 1, sz || 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  function std(color, opts) {
    return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.9, metalness: 0 }, opts || {}));
  }

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Процедурные текстуры на canvas — без внешних картинок
  function proceduralTexture(size, draw, rx, ry) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = maxAniso;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function drawPlaster(ctx, s) {
    ctx.fillStyle = '#ECE0CC';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2200; i++) {
      const v = rand();
      ctx.fillStyle = v < 0.5 ? 'rgba(0, 0, 0,0.03)' : 'rgba(255, 255, 255,0.05)';
      ctx.fillRect(rand() * s, rand() * s, 1.5, 1.5);
    }
    ctx.fillStyle = 'rgba(0, 0, 0,0.02)';
    for (let y = 0; y < s; y += 32) ctx.fillRect(0, y, s, 1);
  }

  function drawBrick(ctx, s) {
    ctx.fillStyle = '#D2C5AE';
    ctx.fillRect(0, 0, s, s);
    const rows = 8;
    const bh = s / rows;
    const bw = s / 4;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * bw / 2;
      for (let c = -1; c < 5; c++) {
        const v = Math.round((rand() - 0.5) * 26);
        ctx.fillStyle = 'rgb(' + (176 + v) + ',' + (96 + v) + ',' + (74 + v) + ')';
        ctx.fillRect(c * bw + off + 1.5, r * bh + 1.5, bw - 3, bh - 3);
      }
    }
  }

  function drawAsphalt(ctx, s) {
    ctx.fillStyle = '#6A706D';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 3000; i++) {
      const g = Math.round(90 + rand() * 60);
      ctx.fillStyle = 'rgba(' + g + ',' + g + ',' + (g + 8) + ',0.5)';
      ctx.fillRect(rand() * s, rand() * s, 1.5, 1.5);
    }
    ctx.strokeStyle = 'rgba(0, 0, 0,0.15)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      let x = rand() * s;
      let y = rand() * s;
      ctx.moveTo(x, y);
      for (let j = 0; j < 5; j++) {
        x += (rand() - 0.5) * 40;
        y += rand() * 24;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  function drawTile(ctx, s) {
    ctx.fillStyle = '#D3C2A6';
    ctx.fillRect(0, 0, s, s);
    const n = 4;
    const t = s / n;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        ctx.fillStyle = 'rgba(0, 0, 0,' + (rand() * 0.05).toFixed(3) + ')';
        ctx.fillRect(c * t, r * t, t, t);
      }
    }
    ctx.strokeStyle = 'rgba(0, 0, 0,0.14)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath(); ctx.moveTo(i * t, 0); ctx.lineTo(i * t, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * t); ctx.lineTo(s, i * t); ctx.stroke();
    }
  }

  function drawGrass(ctx, s) {
    ctx.fillStyle = '#557F66';
    ctx.fillRect(0, 0, s, s);
    const greens = ['#486C57', '#5E8E72', '#699B7E', '#527C64'];
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = greens[Math.floor(rand() * greens.length)];
      ctx.fillRect(rand() * s, rand() * s, 1.5, 3);
    }
  }

  const plasterTex = proceduralTexture(256, drawPlaster, 0.25, 0.25);
  const brickV = proceduralTexture(256, drawBrick, 1, 12);
  const brickH = proceduralTexture(256, drawBrick, 6, 1);
  const asphaltGround = proceduralTexture(256, drawAsphalt, 60, 60);
  const asphaltPark = proceduralTexture(256, drawAsphalt, 6, 4);
  const asphaltRoad = proceduralTexture(256, drawAsphalt, 24, 2);
  const tileWalk = proceduralTexture(256, drawTile, 2, 14);
  const tileCross = proceduralTexture(256, drawTile, 18, 1.5);
  const grassTex = proceduralTexture(256, drawGrass, 14, 9);
  const plasterNeighbor = proceduralTexture(256, drawPlaster, 3, 5);

  function numberTexture(n) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#202D2A';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#CFB17E';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = '#CFB17E';
    ctx.font = 'bold 76px Onest, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), 64, 70);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = maxAniso;
    return tex;
  }

  function makeGlowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 255, 255,1)');
    g.addColorStop(0.4, 'rgba(255, 255, 255,0.35)');
    g.addColorStop(1, 'rgba(255, 255, 255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  const glowTex = makeGlowTexture();

  const smallGlows = [];
  function glowSprite(x, y, z, scale, opacity, collect) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex, color: 0xCFB17E, transparent: true,
      opacity: opacity, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale);
    scene.add(sprite);
    if (collect !== false) smallGlows.push(sprite);
    return sprite;
  }

  /* ---------- Небо, звёзды, солнце ---------- */

  const skyGeo = new THREE.SphereGeometry(230, 32, 20);
  const skyPos = skyGeo.attributes.position;
  const tmpColor = new THREE.Color();
  function computeSkyColors(horizonHex, midHex, zenithHex) {
    const h = new THREE.Color(horizonHex);
    const m = new THREE.Color(midHex);
    const z = new THREE.Color(zenithHex);
    const arr = new Float32Array(skyPos.count * 3);
    for (let i = 0; i < skyPos.count; i++) {
      const t = Math.max(0, skyPos.getY(i) / 230);
      if (t < 0.35) tmpColor.copy(h).lerp(m, t / 0.35);
      else tmpColor.copy(m).lerp(z, (t - 0.35) / 0.65);
      arr[i * 3] = tmpColor.r;
      arr[i * 3 + 1] = tmpColor.g;
      arr[i * 3 + 2] = tmpColor.b;
    }
    return arr;
  }
  const skyCur = computeSkyColors(0xDBC59E, 0xCFB17D, 0x577D74);
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyCur, 3));
  const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  const starPositions = [];
  const srand = seededRand(77);
  for (let i = 0; i < 300; i++) {
    const az = srand() * Math.PI * 2;
    const el = 0.15 + srand() * 1.3;
    const r = 215;
    starPositions.push(r * Math.cos(el) * Math.cos(az), r * Math.sin(el), r * Math.cos(el) * Math.sin(az));
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  const starsMat = new THREE.PointsMaterial({
    color: 0xECF0EF, size: 1.1, sizeAttenuation: true,
    transparent: true, opacity: 0, fog: false, depthWrite: false
  });
  const stars = new THREE.Points(starGeo, starsMat);
  stars.visible = false;
  scene.add(stars);

  const SUN_POS = new THREE.Vector3(150, 52, 85);
  const sunBall = new THREE.Mesh(new THREE.SphereGeometry(6, 20, 20), new THREE.MeshBasicMaterial({ color: 0xE5D5B9, fog: false }));
  sunBall.position.copy(SUN_POS);
  scene.add(sunBall);
  const orbGlow = glowSprite(SUN_POS.x, SUN_POS.y, SUN_POS.z, 42, 0.35, false);
  orbGlow.material.fog = false;

  const hemi = new THREE.HemisphereLight(0xD1B583, 0x4E765F, 0.7);
  scene.add(hemi);
  // Мягкий заполняющий свет, чтобы тени не были чёрными
  const ambient = new THREE.AmbientLight(0x577D74, 0.32);
  scene.add(ambient);
  const fill = new THREE.DirectionalLight(0x93A7A2, 0.35);
  fill.position.set(-50, 30, -40);
  scene.add(fill);
  const sun = new THREE.DirectionalLight(0xD4BA8C, 1.8);
  sun.position.set(70, 30, 45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
  sun.shadow.camera.left = -52;
  sun.shadow.camera.right = 52;
  sun.shadow.camera.top = 52;
  sun.shadow.camera.bottom = -52;
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 260;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  // Окружение для отражений в стёклах и машинах — из того же неба
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(skyGeo, skyMat));
  const envSun = new THREE.Mesh(new THREE.SphereGeometry(10, 12, 12), new THREE.MeshBasicMaterial({ color: 0xE5D5B9 }));
  envSun.position.copy(SUN_POS);
  envScene.add(envSun);
  function regenEnv() {
    envSun.position.copy(sunBall.position);
    envSun.material.color.copy(sunBall.material.color);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const old = scene.environment;
    scene.environment = pmrem.fromScene(envScene, 0.05).texture;
    pmrem.dispose();
    if (old) old.dispose();
  }
  regenEnv();

  /* ---------- Земля и двор ---------- */

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(280, 280), std(0xFFFFFF, { map: asphaltGround, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(74, 48), std(0xFFFFFF, { map: grassTex, roughness: 1 }));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(0, 0.02, 21);
  lawn.receiveShadow = true;
  scene.add(lawn);

  function flatRect(w, d, x, z, material, y) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y || 0.04, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }
  flatRect(5, 32, 0, 22, std(0xFFFFFF, { map: tileWalk }), 0.04);
  flatRect(42, 3, 0, 18, std(0xFFFFFF, { map: tileCross }), 0.05);
  flatRect(14, 9, -17, 28, std(0xFFFFFF, { map: asphaltPark }), 0.05);

  /* ---------- Дом: три секции разной глубины, скошенные края ---------- */

  const FLOORS = DATA.floors;
  const COLS = DATA.cols;
  const FLOOR_H = 3;
  const WIN_W = 1.6;
  const WIN_H = 1.9;
  const COL_SP = 2.6;
  const BODY_H = 28.5;
  const CREAM = 0xECE0CC;
  const TERRA = 0xA98547;
  const WHITE = 0xF4EDE1;

  const SECTIONS = [
    { cx: -6.5, w: 7.8, front: 5.5, depth: 11.0 },
    { cx: 0, w: 5.2, front: 6.2, depth: 12.4 },
    { cx: 6.5, w: 7.8, front: 5.1, depth: 10.2 }
  ];
  const LOGGIA_COLS = [2, 7];
  const BALC_COLS = [4, 5];

  const winX = function (col) { return (col - 1 - (COLS - 1) / 2) * COL_SP; };
  const winY = function (floor) { return (floor - 1) * FLOOR_H + 1.9; };
  const frontOf = function (col) { return col <= 3 ? 5.5 : col <= 5 ? 6.2 : 5.1; };
  const isLoggia = function (apt) { return LOGGIA_COLS.indexOf(apt.col) !== -1 && apt.floor >= 2; };
  // Окна вынесены перед фасадом: передняя грань стены с bevel уходит на front + 0.12
  const windowZ = function (apt) { return frontOf(apt.col) + 0.2; };

  function beveledBlock(w, h, d, bevel) {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(w / 2, 0);
    shape.lineTo(w / 2, h);
    shape.lineTo(-w / 2, h);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, {
      depth: d, bevelEnabled: true, bevelThickness: bevel,
      bevelSize: bevel, bevelSegments: 1, curveSegments: 1
    });
  }

  const plasterMat = std(0xFFFFFF, { map: plasterTex, roughness: 0.95 });
  SECTIONS.forEach(function (s) {
    const body = new THREE.Mesh(beveledBlock(s.w, BODY_H, s.depth, 0.12), plasterMat);
    body.position.set(s.cx, 0, s.front - s.depth);
    body.castShadow = true;
    body.receiveShadow = true;
    scene.add(body);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.5, 0.35, s.depth + 0.5), std(WHITE));
    cornice.position.set(s.cx, BODY_H + 0.17, s.front - s.depth / 2);
    cornice.castShadow = true;
    scene.add(cornice);
  });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(21.6, 0.9, 13.2), std(0x474136, { roughness: 0.95 }));
  plinth.position.set(0, 0.45, 0.1);
  plinth.receiveShadow = true;
  scene.add(plinth);

  const brickVMat = std(0xFFFFFF, { map: brickV, roughness: 0.85 });
  const brickHMat = std(0xFFFFFF, { map: brickH, roughness: 0.85 });
  [-2.6, 2.6].forEach(function (x) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.7, BODY_H, 0.5), brickVMat);
    band.position.set(x, BODY_H / 2, 6.0);
    band.castShadow = true;
    scene.add(band);
  });
  const spandrels = new THREE.InstancedMesh(new THREE.BoxGeometry(7.8, 0.6, 0.16), brickHMat, FLOORS);
  for (let f = 1; f <= FLOORS; f++) {
    setInstance(spandrels, f - 1, 6.5, winY(f) - 1.32, 5.1 + 0.06);
  }
  scene.add(spandrels);

  /* ---------- Окна ---------- */

  const aptByIndex = DATA.apartments;
  const N = FLOORS * COLS;

  const frameShape = new THREE.Shape();
  const fw = WIN_W + 0.34;
  const fh = WIN_H + 0.34;
  frameShape.moveTo(-fw / 2, -fh / 2);
  frameShape.lineTo(fw / 2, -fh / 2);
  frameShape.lineTo(fw / 2, fh / 2);
  frameShape.lineTo(-fw / 2, fh / 2);
  frameShape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-WIN_W / 2, -WIN_H / 2);
  hole.lineTo(WIN_W / 2, -WIN_H / 2);
  hole.lineTo(WIN_W / 2, WIN_H / 2);
  hole.lineTo(-WIN_W / 2, WIN_H / 2);
  hole.closePath();
  frameShape.holes.push(hole);
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.16, bevelEnabled: false });
  const frames = new THREE.InstancedMesh(frameGeo, std(WHITE, { roughness: 0.6 }), N);

  const glassGeo = new THREE.BoxGeometry(WIN_W, WIN_H, 0.06);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.12, metalness: 0.55, envMapIntensity: 1.2 });
  const glass = new THREE.InstancedMesh(glassGeo, glassMat, N);

  const muntinsV = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, WIN_H, 0.05), std(WHITE, { roughness: 0.6 }), N);
  const muntinsH = new THREE.InstancedMesh(new THREE.BoxGeometry(WIN_W, 0.06, 0.05), std(WHITE, { roughness: 0.6 }), N);

  const innerGlowGeo = new THREE.PlaneGeometry(WIN_W, WIN_H);
  const innerGlow = new THREE.InstancedMesh(innerGlowGeo, new THREE.MeshBasicMaterial({
    map: glowTex, color: 0xFFFFFF, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false
  }), N);

  const sillApts = aptByIndex.filter(function (a) { return !isLoggia(a); });
  const sills = new THREE.InstancedMesh(new THREE.BoxGeometry(WIN_W + 0.36, 0.06, 0.24), std(WHITE, { roughness: 0.5 }), sillApts.length);

  aptByIndex.forEach(function (apt, i) {
    const x = winX(apt.col);
    const y = winY(apt.floor);
    const z = windowZ(apt);
    setInstance(frames, i, x, y, z - 0.02);
    setInstance(glass, i, x, y, z);
    setInstance(muntinsV, i, x, y, z + 0.05);
    setInstance(muntinsH, i, x, y + 0.25, z + 0.05);
    setInstance(innerGlow, i, x, y, z + 0.045);
    glass.setColorAt(i, new THREE.Color(0x5A8278));
    innerGlow.setColorAt(i, new THREE.Color(0x000000));
  });
  sillApts.forEach(function (apt, i) {
    setInstance(sills, i, winX(apt.col), winY(apt.floor) - WIN_H / 2 - 0.05, frontOf(apt.col) + 0.22);
  });
  scene.add(frames, glass, muntinsV, muntinsH, innerGlow, sills);

  const curtainIdx = [];
  aptByIndex.forEach(function (apt, i) {
    if (!isLoggia(apt) && rand() < 0.3) curtainIdx.push(i);
  });
  const curtains = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.72, WIN_H * 0.92),
    std(0xEDE1CE, { roughness: 1, side: THREE.DoubleSide }),
    curtainIdx.length
  );
  curtainIdx.forEach(function (idx, k) {
    const apt = aptByIndex[idx];
    const side = rand() < 0.5 ? -0.42 : 0.42;
    setInstance(curtains, k, winX(apt.col) + side, winY(apt.floor) + 0.03, windowZ(apt) + 0.04);
  });
  scene.add(curtains);

  const flowerIdx = [];
  aptByIndex.forEach(function (apt, i) {
    if (!isLoggia(apt) && rand() < 0.2) flowerIdx.push(i);
  });
  const flowerBoxes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.75, 0.15, 0.2), std(0x906E35), flowerIdx.length);
  const blooms = new THREE.InstancedMesh(new THREE.SphereGeometry(0.08, 8, 8), std(0xFFFFFF), flowerIdx.length * 3);
  const bloomColors = [0xC7A467, 0xBE9650, 0x96AAA5];
  flowerIdx.forEach(function (idx, k) {
    const apt = aptByIndex[idx];
    const x = winX(apt.col);
    const y = winY(apt.floor) - WIN_H / 2 - 0.12;
    const z = frontOf(apt.col) + 0.3;
    setInstance(flowerBoxes, k, x, y, z);
    for (let j = 0; j < 3; j++) {
      setInstance(blooms, k * 3 + j, x - 0.22 + j * 0.22, y + 0.14, z);
      blooms.setColorAt(k * 3 + j, new THREE.Color(bloomColors[(k + j) % 3]));
    }
  });
  scene.add(flowerBoxes, blooms);

  const acIdx = [];
  aptByIndex.forEach(function (apt, i) {
    if (!isLoggia(apt) && rand() < 0.18) acIdx.push(i);
  });
  const acUnits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.65, 0.5, 0.28), std(0xE8E8E8, { roughness: 0.6 }), acIdx.length);
  const acFans = new THREE.InstancedMesh(new THREE.CircleGeometry(0.16, 12), std(0x273834), acIdx.length);
  acIdx.forEach(function (idx, k) {
    const apt = aptByIndex[idx];
    const x = winX(apt.col) + WIN_W / 2 + 0.55;
    const y = winY(apt.floor) - 0.5;
    const z = frontOf(apt.col) + 0.32;
    setInstance(acUnits, k, x, y, z);
    setInstance(acFans, k, x, y, z + 0.15);
  });
  scene.add(acUnits, acFans);

  const sideCount = 2 * FLOORS * 4;
  const sideGlass = new THREE.InstancedMesh(glassGeo, glassMat.clone(), sideCount);
  let si = 0;
  [-1, 1].forEach(function (side) {
    for (let f = 1; f <= FLOORS; f++) {
      for (let c = 0; c < 4; c++) {
        setInstance(sideGlass, si, side * 10.42, winY(f), -3.6 + c * 2.4, 1, 1, 1, Math.PI / 2);
        sideGlass.setColorAt(si, new THREE.Color(rand() < 0.35 ? 0xD7BE93 : 0xA9B9B5));
        si++;
      }
    }
  });
  scene.add(sideGlass);

  /* ---------- Лоджии и балконы ---------- */

  const loggiaApts = aptByIndex.filter(isLoggia);
  const niches = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, 2.6, 0.1), std(0x665A47), loggiaApts.length);
  const loggiaGlass = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 0.5, 0.05),
    std(0xCBD4D2, { transparent: true, opacity: 0.4, roughness: 0.15, metalness: 0.3 }), loggiaApts.length);
  const loggiaRails = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, 0.07, 0.08), std(WHITE), loggiaApts.length);
  loggiaApts.forEach(function (apt, i) {
    const x = winX(apt.col);
    const y = winY(apt.floor);
    const front = frontOf(apt.col);
    setInstance(niches, i, x, y, front + 0.14);
    setInstance(loggiaGlass, i, x, y - 1.15, front + 0.34);
    setInstance(loggiaRails, i, x, y - 0.9, front + 0.34);
  });
  scene.add(niches, loggiaGlass, loggiaRails);

  const balcApts = aptByIndex.filter(function (a) { return BALC_COLS.indexOf(a.col) !== -1 && a.floor >= 2; });
  const slabs = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, 0.16, 1.2), std(WHITE), balcApts.length);
  const balcGlass = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 0.55, 0.04),
    std(0xCBD4D2, { transparent: true, opacity: 0.35, roughness: 0.15, metalness: 0.3 }), balcApts.length);
  const balcBars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), std(WHITE, { roughness: 0.5 }), balcApts.length * 5);
  const balcRails = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, 0.07, 0.07), std(WHITE), balcApts.length);
  balcApts.forEach(function (apt, i) {
    const x = winX(apt.col);
    const y = winY(apt.floor) - 1.6;
    const front = frontOf(apt.col);
    setInstance(slabs, i, x, y, front + 0.6);
    setInstance(balcGlass, i, x, y + 0.32, front + 1.14);
    setInstance(balcRails, i, x, y + 0.6, front + 1.14);
    for (let j = 0; j < 5; j++) {
      setInstance(balcBars, i * 5 + j, x - 1 + j * 0.5, y + 0.32, front + 1.16);
    }
  });
  slabs.castShadow = true;
  scene.add(slabs, balcGlass, balcBars, balcRails);

  /* ---------- Подъезды и крыша ---------- */

  [[-5.2, 5.5, 1], [5.2, 5.1, 2]].forEach(function (p) {
    const x = p[0];
    const front = p[1];
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.5, 0.25), std(0x323835));
    door.position.set(x, 1.35, front + 0.12);
    scene.add(door);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 1.5), brickHMat);
    canopy.position.set(x, 2.95, front + 0.7);
    canopy.castShadow = true;
    scene.add(canopy);
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 1.2), std(0xC9BCA6));
    step.position.set(x, 0.09, front + 0.7);
    scene.add(step);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), new THREE.MeshBasicMaterial({ color: 0xCFB17E }));
    lamp.position.set(x, 2.78, front + 1.2);
    scene.add(lamp);
    glowSprite(x, 2.78, front + 1.25, 1.4, 0.35);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.06), std(0x273834));
    panel.position.set(x + 0.85, 1.5, front + 0.14);
    scene.add(panel);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.08), new THREE.MeshBasicMaterial({ color: 0xCFB17E }));
    screen.position.set(x + 0.85, 1.58, front + 0.18);
    scene.add(screen);

    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55),
      new THREE.MeshBasicMaterial({ map: numberTexture(p[2]) }));
    plate.position.set(x, 3.6, front + 0.13);
    scene.add(plate);

    [-1.15, 1.15].forEach(function (dx) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.3), std(0x798981, { roughness: 0.4 }));
      rail.position.set(x + dx, 0.95, front + 0.7);
      rail.rotation.x = 0.12;
      scene.add(rail);
      [0.25, 1.1].forEach(function (dz) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), std(0x798981, { roughness: 0.4 }));
        post.position.set(x + dx, 0.5, front + dz);
        scene.add(post);
      });
    });
  });

  [[-10.2, 5.62], [-2.85, 6.32], [2.85, 6.32], [10.2, 5.22]].forEach(function (p) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, BODY_H, 8), std(0x8A9891, { roughness: 0.5 }));
    pipe.position.set(p[0], BODY_H / 2, p[1]);
    scene.add(pipe);
  });

  const parapetMat = std(WHITE);
  SECTIONS.forEach(function (s) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.3, 0.5, s.depth + 0.3), parapetMat);
    p.position.set(s.cx, BODY_H + 0.55, s.front - s.depth / 2);
    scene.add(p);
  });
  const machineRoom = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.2, 3.2), std(0xDBCDB5, { map: plasterNeighbor }));
  machineRoom.position.set(-4, BODY_H + 1.4, -1);
  machineRoom.castShadow = true;
  scene.add(machineRoom);
  const stairwell = new THREE.Mesh(new THREE.BoxGeometry(3, 2.7, 2.6), std(0xDBCDB5));
  stairwell.position.set(5, BODY_H + 1.65, 1);
  scene.add(stairwell);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.5, 6), std(0x798981));
  antenna.position.set(7.5, BODY_H + 4.8, -3);
  scene.add(antenna);
  const antenna2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.6, 6), std(0x798981));
  antenna2.position.set(-7, BODY_H + 3.6, 2);
  scene.add(antenna2);
  const dish = new THREE.Mesh(new THREE.CircleGeometry(0.55, 16), std(0xE8E8E8, { side: THREE.DoubleSide, roughness: 0.5 }));
  dish.position.set(-6, BODY_H + 1.6, 3.5);
  dish.rotation.set(-0.4, 0.5, 0);
  scene.add(dish);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0xCBAA71 }));
  beacon.position.set(7.5, BODY_H + 7.1, -3);
  scene.add(beacon);

  /* ---------- Строящийся корпус и кран ---------- */

  const siteX = -26;
  const siteZ = -3;
  const siteLevels = 5;
  const siteSlabs = new THREE.InstancedMesh(new THREE.BoxGeometry(12, 0.3, 9), std(0xB2A998), siteLevels + 1);
  for (let i = 0; i <= siteLevels; i++) {
    setInstance(siteSlabs, i, siteX, i * FLOOR_H + 0.15, siteZ);
  }
  siteSlabs.castShadow = true;
  scene.add(siteSlabs);

  const siteCols = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, FLOOR_H, 0.35), std(0xA39989), 4 * 3 * siteLevels);
  let ci = 0;
  for (let lvl = 0; lvl < siteLevels; lvl++) {
    for (let cx = 0; cx < 4; cx++) {
      for (let cz = 0; cz < 3; cz++) {
        setInstance(siteCols, ci, siteX - 5.4 + cx * 3.6, lvl * FLOOR_H + FLOOR_H / 2 + 0.3, siteZ - 3.9 + cz * 3.9);
        ci++;
      }
    }
  }
  scene.add(siteCols);

  const net = new THREE.Mesh(new THREE.PlaneGeometry(12, FLOOR_H),
    std(0x486C57, { transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  net.position.set(siteX, siteLevels * FLOOR_H - FLOOR_H / 2, siteZ + 4.5);
  scene.add(net);

  const craneX = -16;
  const craneZ = -6;
  const MAST_H = 30;
  const craneMat = std(0xBE9650, { roughness: 0.6 });
  const crane = new THREE.Group();
  crane.position.set(craneX, 0, craneZ);
  scene.add(crane);

  const barGeo = new THREE.BoxGeometry(1, 1, 1);
  const mastBars = new THREE.InstancedMesh(barGeo, craneMat, 4 + 15 * 8);
  let mi = 0;
  [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]].forEach(function (p) {
    setInstance(mastBars, mi++, p[0], MAST_H / 2, p[1], 0.16, MAST_H, 0.16);
  });
  for (let seg = 0; seg < 15; seg++) {
    const y = seg * 2 + 1;
    setInstance(mastBars, mi++, 0, y + 1, 0.7, 1.56, 0.1, 0.1);
    setInstance(mastBars, mi++, 0, y + 1, -0.7, 1.56, 0.1, 0.1);
    setInstance(mastBars, mi++, 0.7, y + 1, 0, 0.1, 0.1, 1.56);
    setInstance(mastBars, mi++, -0.7, y + 1, 0, 0.1, 0.1, 1.56);
    const rz = (seg % 2 === 0 ? 1 : -1) * 0.62;
    setInstance(mastBars, mi++, 0, y, 0.7, 0.08, 2.5, 0.08, 0, rz);
    setInstance(mastBars, mi++, 0, y, -0.7, 0.08, 2.5, 0.08, 0, -rz);
    setInstance(mastBars, mi++, 0.7, y, 0, 0.08, 2.5, 0.08, Math.PI / 2, rz);
    setInstance(mastBars, mi++, -0.7, y, 0, 0.08, 2.5, 0.08, Math.PI / 2, -rz);
  }
  mastBars.castShadow = !isMobile;
  crane.add(mastBars);

  const jibGroup = new THREE.Group();
  jibGroup.position.y = MAST_H;
  crane.add(jibGroup);

  const slew = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 1.8), craneMat);
  slew.position.y = 0.4;
  jibGroup.add(slew);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.7, 1.5), std(0xBE9650, { roughness: 0.6 }));
  cab.position.set(0.9, 1.6, 0.9);
  jibGroup.add(cab);
  const cabGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), std(0xA9B9B5, { roughness: 0.1, metalness: 0.6 }));
  cabGlass.position.set(0.9, 1.7, 1.66);
  jibGroup.add(cabGlass);

  const JIB_L = 12;
  const jibChords = new THREE.InstancedMesh(barGeo, craneMat, 3 + 6 * 2);
  let ji = 0;
  setInstance(jibChords, ji++, JIB_L / 2, 0.9, 0.45, JIB_L, 0.12, 0.12);
  setInstance(jibChords, ji++, JIB_L / 2, 0.9, -0.45, JIB_L, 0.12, 0.12);
  setInstance(jibChords, ji++, JIB_L / 2, 2.1, 0, JIB_L, 0.12, 0.12);
  for (let s = 0; s < 6; s++) {
    const x = s * 2 + 1;
    setInstance(jibChords, ji++, x, 1.5, 0.45, 0.08, 1.4, 0.08, 0, s % 2 ? 0.7 : -0.7);
    setInstance(jibChords, ji++, x, 1.5, -0.45, 0.08, 1.4, 0.08, 0, s % 2 ? -0.7 : 0.7);
  }
  jibGroup.add(jibChords);

  const counterJib = new THREE.Mesh(new THREE.BoxGeometry(5, 0.5, 1.2), craneMat);
  counterJib.position.set(-2.9, 1, 0);
  jibGroup.add(counterJib);
  const counterweight = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 1.6), std(0x798981));
  counterweight.position.set(-4.8, 0.4, 0);
  jibGroup.add(counterweight);

  const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 1), std(0x798981));
  trolley.position.set(8.5, 0.65, 0);
  jibGroup.add(trolley);
  const CABLE_L = 12;
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, CABLE_L, 5), std(0x4A4A4A));
  cable.position.set(8.5, 0.45 - CABLE_L / 2, 0);
  jibGroup.add(cable);
  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.5), std(0xBE9650, { roughness: 0.5 }));
  hook.position.set(8.5, 0.45 - CABLE_L - 0.35, 0);
  jibGroup.add(hook);
  const craneBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: 0xCBAA71 }));
  craneBeacon.position.set(0, 3, 0);
  jibGroup.add(craneBeacon);
  jibGroup.rotation.y = 0.5;

  /* ---------- Двор ---------- */

  const trees = [];
  [[-12, 12, 3.4, 0], [-18, 17, 4.2, 1], [12, 12, 3.0, 1], [18, 16, 4.6, 0],
   [22, 24, 3.6, 1], [-24, 24, 4.0, 0], [9, 32, 3.2, 0], [-9, 33, 4.4, 1],
   [16, 34, 3.8, 1], [-27, 34, 3.4, 0], [26, 12, 4.2, 1], [-31, 14, 3.6, 0],
   [30, 30, 4.0, 0], [-34, 28, 3.2, 1], [-14, 36, 3.8, 0], [20, 37, 4.2, 1],
   [32, 20, 3.4, 0], [-36, 20, 4.0, 1], [6, 38, 3.0, 1], [-4, 39, 3.6, 0],
   [28, 36, 3.8, 0], [-30, 38, 3.4, 1]]
    .forEach(function (t) { trees.push({ x: t[0], z: t[1], h: t[2], type: t[3] }); });

  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.24, 1, 7), std(0x564830), trees.length);
  const coniferCount = trees.filter(function (t) { return t.type === 0; }).length;
  const conifers = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 9), std(0xFFFFFF), coniferCount * 2);
  const crownCount = trees.length - coniferCount;
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std(0xFFFFFF), crownCount * 3);
  const coniferColors = [0x3D5B49, 0x466955, 0x365041];
  const crownColors = [0x527A63, 0x5B896E, 0x486C57];
  let ti = 0, cf = 0, cr = 0;
  trees.forEach(function (t) {
    setInstance(trunks, ti++, t.x, t.h * 0.3, t.z, 1, t.h * 0.6, 1);
    if (t.type === 0) {
      setInstance(conifers, cf, t.x, t.h * 0.62, t.z, t.h * 0.36, t.h * 0.6, t.h * 0.36);
      conifers.setColorAt(cf, new THREE.Color(coniferColors[cf % 3]));
      cf++;
      setInstance(conifers, cf, t.x, t.h * 0.92, t.z, t.h * 0.26, t.h * 0.45, t.h * 0.26);
      conifers.setColorAt(cf, new THREE.Color(coniferColors[(cf + 1) % 3]));
      cf++;
    } else {
      setInstance(crowns, cr, t.x, t.h * 0.8, t.z, t.h * 0.3, t.h * 0.28, t.h * 0.3);
      crowns.setColorAt(cr, new THREE.Color(crownColors[cr % 3]));
      cr++;
      setInstance(crowns, cr, t.x - t.h * 0.16, t.h * 0.66, t.z + t.h * 0.08, t.h * 0.2, t.h * 0.18, t.h * 0.2);
      crowns.setColorAt(cr, new THREE.Color(crownColors[(cr + 1) % 3]));
      cr++;
      setInstance(crowns, cr, t.x + t.h * 0.15, t.h * 0.7, t.z - t.h * 0.06, t.h * 0.18, t.h * 0.16, t.h * 0.18);
      crowns.setColorAt(cr, new THREE.Color(crownColors[(cr + 2) % 3]));
      cr++;
    }
  });
  trunks.castShadow = conifers.castShadow = crowns.castShadow = true;
  scene.add(trunks, conifers, crowns);

  const bushPos = [[-3.2, 10], [3.2, 11], [-3.2, 20], [3.2, 21], [-3.2, 28], [3.2, 29],
   [-6, 18.8], [6, 18.8], [-10, 18.8], [10, 18.8], [-14, 18.8], [14, 18.8],
   [-2.8, 34], [2.8, 34], [-12, 26], [12, 30], [-20, 22], [20, 26]];
  const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), std(0xFFFFFF), bushPos.length);
  bushPos.forEach(function (b, i) {
    const s = 0.7 + rand() * 0.6;
    setInstance(bushes, i, b[0], 0.35 * s, b[1], s, s * 0.8, s);
    bushes.setColorAt(i, new THREE.Color(crownColors[i % 3]));
  });
  bushes.castShadow = true;
  scene.add(bushes);

  const bedPos = [[-8, 22], [8, 22], [-8, 31], [8, 31], [-14, 30], [0, 35]];
  const rims = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.35, 1.4, 0.3, 18), std(TERRA), bedPos.length);
  const soils = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.2, 1.2, 0.28, 18), std(0x473C28), bedPos.length);
  const bedBlooms = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 8), std(0xFFFFFF), bedPos.length * 10);
  const bedColors = [0xC7A467, 0xBE9650, 0x96AAA5, 0xCFB17C];
  bedPos.forEach(function (b, i) {
    setInstance(rims, i, b[0], 0.15, b[1]);
    setInstance(soils, i, b[0], 0.17, b[1]);
    for (let j = 0; j < 10; j++) {
      const a = rand() * Math.PI * 2;
      const r = rand() * 0.95;
      setInstance(bedBlooms, i * 10 + j, b[0] + Math.cos(a) * r, 0.36 + rand() * 0.1, b[1] + Math.sin(a) * r);
      bedBlooms.setColorAt(i * 10 + j, new THREE.Color(bedColors[(i + j) % 4]));
    }
  });
  scene.add(rims, soils, bedBlooms);

  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.6, 24), std(0xC9BCA6));
  basin.position.set(0, 0.3, 27);
  basin.castShadow = true;
  scene.add(basin);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.1, 24),
    std(0x98AAA6, { roughness: 0.1, metalness: 0.4 }));
  water.position.set(0, 0.56, 27);
  scene.add(water);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.4, 12), std(0xC9BCA6));
  column.position.set(0, 1.2, 27);
  scene.add(column);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.5, 0.3, 16), std(0xC9BCA6));
  bowl.position.set(0, 1.95, 27);
  scene.add(bowl);
  const jet = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.3, 10),
    std(0xD4DBD9, { transparent: true, opacity: 0.6, roughness: 0.1 }));
  jet.position.set(0, 2.7, 27);
  scene.add(jet);

  const benchPos = [[-4.2, 12, Math.PI / 2], [4.2, 14, -Math.PI / 2], [-4.2, 24, Math.PI / 2],
   [4.2, 31, -Math.PI / 2], [-4.2, 33, Math.PI / 2], [10, 18.9, Math.PI]];
  const seats = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 0.12, 0.6), std(0x846E47), benchPos.length);
  const backs = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 0.5, 0.1), std(0x846E47), benchPos.length);
  const legs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.45, 0.5), std(0x4A4A4A), benchPos.length * 2);
  benchPos.forEach(function (b, i) {
    setInstance(seats, i, b[0], 0.48, b[1], 1, 1, 1, b[2]);
    setInstance(backs, i, b[0] + Math.cos(b[2]) * 0.28, 0.82, b[1] - Math.sin(b[2]) * 0.28, 1, 1, 1, b[2]);
    setInstance(legs, i * 2, b[0] + Math.sin(b[2]) * 0.8, 0.22, b[1] + Math.cos(b[2]) * 0.8, 1, 1, 1, b[2]);
    setInstance(legs, i * 2 + 1, b[0] - Math.sin(b[2]) * 0.8, 0.22, b[1] - Math.cos(b[2]) * 0.8, 1, 1, 1, b[2]);
  });
  scene.add(seats, backs, legs);

  const sandbox = new THREE.Mesh(new THREE.BoxGeometry(3, 0.3, 3), std(0xD5BA8D));
  sandbox.position.set(14, 0.15, 22);
  scene.add(sandbox);
  const slidePlatform = new THREE.Mesh(new THREE.BoxGeometry(1, 1.5, 1), std(0xC7A467));
  slidePlatform.position.set(17, 0.75, 20.5);
  slidePlatform.castShadow = true;
  scene.add(slidePlatform);
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 2.6), std(0xBE9650, { roughness: 0.4 }));
  slide.position.set(17, 0.85, 22.2);
  slide.rotation.x = 0.55;
  scene.add(slide);
  const swingBar = new THREE.Mesh(new THREE.BoxGeometry(3, 0.12, 0.12), std(0x567C72));
  swingBar.position.set(13.5, 2.2, 25.5);
  scene.add(swingBar);
  [[-1.4], [1.4]].forEach(function (p) {
    [-0.5, 0.5].forEach(function (dz) {
      const legM = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.4, 0.1), std(0x567C72));
      legM.position.set(13.5 + p[0], 1.1, 25.5 + dz);
      legM.rotation.x = dz > 0 ? -0.22 : 0.22;
      scene.add(legM);
    });
  });
  [-0.6, 0.6].forEach(function (dx) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 4), std(0x4A4A4A));
    rope.position.set(13.5 + dx, 1.4, 25.5);
    scene.add(rope);
    const seatM = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.25), std(0xC7A467));
    seatM.position.set(13.5 + dx, 0.6, 25.5);
    scene.add(seatM);
  });

  const marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.12, 4.5),
    std(0xFFFFFF, { transparent: true, opacity: 0.7 }), 6);
  for (let i = 0; i < 6; i++) {
    dummy.position.set(-22.5 + i * 2.3, 0.06, 28);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    marks.setMatrixAt(i, dummy.matrix);
  }
  scene.add(marks);

  const carColors = [0xA57F3D, 0x567C72, 0xBE9650, 0xE8E8E8, 0x4E765F];
  const carBodies = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.65, 4.2), std(0xFFFFFF, { roughness: 0.3, metalness: 0.4 }), 5);
  const carCabs = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.55, 2.2), std(0xA9B9B5, { roughness: 0.1, metalness: 0.6 }), 5);
  const wheels = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.25, 10), std(0x222222), 20);
  for (let i = 0; i < 5; i++) {
    const x = -21.4 + i * 2.3;
    const z = 28 + (rand() - 0.5) * 0.6;
    setInstance(carBodies, i, x, 0.55, z);
    carBodies.setColorAt(i, new THREE.Color(carColors[i]));
    setInstance(carCabs, i, x, 1.1, z - 0.2);
    [[-0.85, -1.4], [0.85, -1.4], [-0.85, 1.4], [0.85, 1.4]].forEach(function (w, j) {
      setInstance(wheels, i * 4 + j, x + w[0], 0.32, z + w[1], 1, 1, 1, 0, Math.PI / 2);
    });
  }
  carBodies.castShadow = true;
  scene.add(carBodies, carCabs, wheels);

  const lampPos = [[-3.4, 13], [3.4, 15], [-3.4, 25], [3.4, 30], [-3.4, 35], [3.4, 37]];
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.1, 4.2, 8), std(0x4A4A4A), lampPos.length);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 10, 10), new THREE.MeshBasicMaterial({ color: 0xCFB17E }), lampPos.length);
  lampPos.forEach(function (p, i) {
    setInstance(poles, i, p[0], 2.1, p[1]);
    setInstance(heads, i, p[0], 4.3, p[1]);
    glowSprite(p[0], 4.3, p[1], 1.6, 0.3);
  });
  scene.add(poles, heads);

  const peoplePos = [[1.5, 16], [-2, 23], [12.5, 20.5], [-15, 26], [4.8, 25.5],
   [-1.5, 31], [2.5, 28.5], [-6, 19.5], [8, 33], [-11, 29]];
  const peopleColors = [0xA57F3D, 0x567C72, 0xBE9650, 0x4E765F, 0x96AAA5, 0x577D74, 0xE8E8E8, 0xCEB07C, 0x619175, 0x846838];
  const torsos = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.2, 0.45, 4, 8), std(0xFFFFFF), peoplePos.length);
  const legsP = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.08, 0.55, 6), std(0x273834), peoplePos.length * 2);
  const headsP = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 10, 10), std(0xD2B685), peoplePos.length);
  peoplePos.forEach(function (p, i) {
    const ry = rand() * Math.PI;
    const sy = 0.9 + rand() * 0.25;
    setInstance(torsos, i, p[0], 0.95 * sy, p[1], 1, sy, 1, ry);
    torsos.setColorAt(i, new THREE.Color(peopleColors[i]));
    setInstance(legsP, i * 2, p[0] - 0.09, 0.28, p[1], 1, 1, 1, ry);
    setInstance(legsP, i * 2 + 1, p[0] + 0.09, 0.28, p[1], 1, 1, 1, ry);
    setInstance(headsP, i, p[0], 1.45 * sy, p[1]);
  });
  torsos.castShadow = true;
  scene.add(torsos, legsP, headsP);

  /* ---------- Соседние дома и дорога ---------- */

  const NEIGHBORS = [
    { x: -46, z: -75, w: 14, h: 22, d: 10, c: 0xC9BFAF },
    { x: -16, z: -85, w: 16, h: 28, d: 11, c: 0xBEB4A3 },
    { x: 14, z: -78, w: 13, h: 18, d: 10, c: 0xC4BAA9 },
    { x: 42, z: -72, w: 15, h: 25, d: 11, c: 0xB9B0A0 },
    { x: -70, z: -20, w: 12, h: 16, d: 10, c: 0xC2B9A9 },
    { x: 70, z: -15, w: 12, h: 20, d: 10, c: 0xBCB4A6 }
  ];
  let neighborWinCount = 0;
  NEIGHBORS.forEach(function (n) {
    n.cols = Math.floor(n.w / 2.4);
    n.rows = Math.floor(n.h / 3);
    neighborWinCount += n.cols * n.rows;
    const body = new THREE.Mesh(new THREE.BoxGeometry(n.w, n.h, n.d), std(n.c, { map: plasterNeighbor, roughness: 0.95 }));
    body.position.set(n.x, n.h / 2, n.z);
    body.receiveShadow = true;
    scene.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), std(0x75837C, { roughness: 0.9 }));
    roof.scale.set(n.w * 0.78, 3.2, n.d * 0.78);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(n.x, n.h + 1.6, n.z);
    scene.add(roof);
  });
  const neighborFrames = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 1.7, 0.1), std(0xD2C8B6), neighborWinCount);
  const neighborWins = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 1.5, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xFFFFFF }), neighborWinCount);
  let nw = 0;
  NEIGHBORS.forEach(function (n) {
    for (let r = 0; r < n.rows; r++) {
      for (let c = 0; c < n.cols; c++) {
        const x = n.x - (n.cols - 1) * 1.2 + c * 2.4;
        const y = 2 + r * 3;
        setInstance(neighborFrames, nw, x, y, n.z + n.d / 2 + 0.05);
        setInstance(neighborWins, nw, x, y, n.z + n.d / 2 + 0.1);
        neighborWins.setColorAt(nw, new THREE.Color(rand() < 0.25 ? 0xCAA971 : 0x8DA19C));
        nw++;
      }
    }
  });
  scene.add(neighborFrames, neighborWins);

  flatRect(120, 8, 0, -16, std(0xFFFFFF, { map: asphaltRoad, roughness: 0.95 }), 0.03);
  flatRect(120, 2, 0, -11, std(0xFFFFFF, { map: tileCross }), 0.04);
  const dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 0.15),
    std(0xFFFFFF, { transparent: true, opacity: 0.7 }), 24);
  for (let i = 0; i < 24; i++) {
    dummy.position.set(-57 + i * 5, 0.05, -16);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashes.setMatrixAt(i, dummy.matrix);
  }
  scene.add(dashes);

  [0x619175, 0xD0B380, 0x98ABA6].forEach(function (c, i) {
    const x = -30 + i * 26;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.65, 4.2), std(c, { roughness: 0.3, metalness: 0.4 }));
    body.position.set(x, 0.55, -14.5);
    body.rotation.y = Math.PI / 2;
    scene.add(body);
    const cabM = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 2.2), std(0xA9B9B5, { roughness: 0.1, metalness: 0.6 }));
    cabM.position.set(x, 1.1, -14.5);
    cabM.rotation.y = Math.PI / 2;
    scene.add(cabM);
  });

  /* ---------- Состояние окон, фокус камеры, панель действий ---------- */

  const COLOR_LIT = new THREE.Color(0xD7BE93);
  const COLOR_HOVER = new THREE.Color(0xE7D8BE);
  const COLOR_DIM = new THREE.Color(0x93A7A2);
  const COLOR_DARK = new THREE.Color(0x5A8278);
  const GLOW_BASE = new THREE.Color(0xCFB17E);
  const glowTmp = new THREE.Color();
  let glowFactor = 0.3;
  const BLACK = new THREE.Color(0x000000);

  const litSet = new Set();
  const indexById = new Map();
  aptByIndex.forEach(function (apt, i) { indexById.set(apt.id, i); });

  const outlineGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(WIN_W + 0.5, WIN_H + 0.5, 0.3));
  const pinOutline = new THREE.LineSegments(outlineGeo, new THREE.LineBasicMaterial({ color: 0xCEB07C }));
  pinOutline.visible = false;
  scene.add(pinOutline);
  const focusOutline = new THREE.LineSegments(outlineGeo, new THREE.LineBasicMaterial({ color: 0xECF0EF }));
  focusOutline.visible = false;
  scene.add(focusOutline);

  function syncWindows() {
    const state = HERO.getState();
    aptByIndex.forEach(function (apt, i) {
      const lit = litSet.has(apt.id);
      const match = state.roomsFilter === 'all' || apt.rooms === state.roomsFilter;
      const glowing = apt.status === 'free' && lit && match;
      let color = COLOR_DARK;
      if (glowing) color = state.hoverId === apt.id ? COLOR_HOVER : COLOR_LIT;
      else if (apt.status === 'free' && lit) color = COLOR_DIM;
      glass.setColorAt(i, color);
      glowTmp.copy(GLOW_BASE).multiplyScalar(glowFactor);
      innerGlow.setColorAt(i, glowing ? glowTmp : BLACK);
    });
    glass.instanceColor.needsUpdate = true;
    innerGlow.instanceColor.needsUpdate = true;

    const pinned = state.pinnedId ? aptByIndex[indexById.get(state.pinnedId)] : null;
    if (pinned) {
      pinOutline.position.set(winX(pinned.col), winY(pinned.floor), windowZ(pinned) + 0.12);
      pinOutline.visible = true;
      focusPos = new THREE.Vector3(winX(pinned.col), winY(pinned.floor), windowZ(pinned) + 0.3);
      if (actions && actionsTitle) {
        actionsTitle.textContent = 'Квартира №' + pinned.number + ' · ' + pinned.rooms + ' комн. · ' + pinned.area + ' м²';
        actions.hidden = false;
      }
    } else {
      pinOutline.visible = false;
      focusPos = null;
      if (actions) actions.hidden = true;
    }
  }

  HERO.onStateChange(syncWindows);

  if (actionPlan) {
    actionPlan.addEventListener('click', function () {
      const st = HERO.getState();
      const apt = st.pinnedId ? aptByIndex[indexById.get(st.pinnedId)] : null;
      if (apt && window.OGNI_APP) window.OGNI_APP.showPlan(apt.rooms);
    });
  }
  if (actionRequest) {
    actionRequest.addEventListener('click', function () {
      const st = HERO.getState();
      const apt = st.pinnedId ? aptByIndex[indexById.get(st.pinnedId)] : null;
      if (apt && window.OGNI_APP) window.OGNI_APP.requestApt(apt.number);
    });
  }

  const freeApts = aptByIndex.filter(function (a) { return a.status === 'free'; });
  if (reduceMotion) {
    freeApts.forEach(function (a) { litSet.add(a.id); });
    syncWindows();
  } else {
    syncWindows();
    const order = freeApts.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }
    order.forEach(function (apt, i) {
      window.setTimeout(function () {
        litSet.add(apt.id);
        syncWindows();
      }, 600 + i * 45 + Math.random() * 140);
    });
  }

  /* ---------- Камера ---------- */

  const YAW0 = 0.5, PITCH0 = 0.42, R0 = 50;
  const YAW_MIN = -0.35, YAW_MAX = 1.15, PITCH_MIN = 0.18, PITCH_MAX = 0.72;
  let yaw = YAW0, pitch = PITCH0;
  let tYaw = YAW0, tPitch = PITCH0;
  let introT = reduceMotion ? 1 : 0;
  const INTRO_LEN = 3.0;
  const startOffset = { yaw: 1.2, pitch: 0.15, r: 18 };

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function updateCamera() {
    const k = easeOutCubic(introT);
    const iy = yaw + startOffset.yaw * (1 - k);
    const ip = pitch + startOffset.pitch * (1 - k);
    const ir = curRadius + startOffset.r * (1 - k);
    camera.position.set(
      curTarget.x + ir * Math.sin(iy) * Math.cos(ip),
      curTarget.y + ir * Math.sin(ip),
      curTarget.z + ir * Math.cos(iy) * Math.cos(ip)
    );
    camera.lookAt(curTarget);
  }

  const projTmp = new THREE.Vector3();
  function placeActions() {
    if (!actions || actions.hidden || !focusPos) return;
    projTmp.copy(focusPos).project(camera);
    const w = container.clientWidth;
    const h = container.clientHeight;
    const px = (projTmp.x * 0.5 + 0.5) * w;
    const py = (-projTmp.y * 0.5 + 0.5) * h;
    const aw = actions.offsetWidth;
    const ah = actions.offsetHeight;
    let left = px + 24;
    if (left + aw > w - 8) left = px - aw - 24;
    left = Math.max(8, Math.min(w - aw - 8, left));
    const top = Math.max(8, Math.min(h - ah - 8, py - ah / 2));
    actions.style.left = left + 'px';
    actions.style.top = top + 'px';
  }

  /* ---------- Ввод ---------- */

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let dragging = false;
  let lastX = 0, lastY = 0, moved = 0;
  let hoverPending = false;
  let pointerInside = false;

  function pickWindow(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(glass);
    if (hits.length > 0 && hits[0].instanceId !== undefined) {
      return aptByIndex[hits[0].instanceId];
    }
    return null;
  }

  renderer.domElement.addEventListener('pointerdown', function (event) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    dragging = true;
    moved = 0;
    lastX = event.clientX;
    lastY = event.clientY;
    introT = 1;
    renderer.domElement.setPointerCapture(event.pointerId);
    renderer.domElement.style.cursor = 'grabbing';
  });

  renderer.domElement.addEventListener('pointermove', function (event) {
    pointerInside = true;
    if (dragging) {
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      moved += Math.abs(dx) + Math.abs(dy);
      lastX = event.clientX;
      lastY = event.clientY;
      tYaw = Math.min(YAW_MAX, Math.max(YAW_MIN, tYaw - dx * 0.005));
      if (event.pointerType === 'mouse') {
        tPitch = Math.min(PITCH_MAX, Math.max(PITCH_MIN, tPitch + dy * 0.003));
      }
    } else {
      ndc.set(event.clientX, event.clientY);
      hoverPending = true;
    }
  });

  renderer.domElement.addEventListener('pointerup', function (event) {
    const wasDrag = moved > 6;
    dragging = false;
    renderer.domElement.style.cursor = 'grab';
    if (!wasDrag) {
      const apt = pickWindow(event.clientX, event.clientY);
      if (apt) HERO.togglePin(apt.id);
    }
  });

  renderer.domElement.addEventListener('pointercancel', function () {
    dragging = false;
    renderer.domElement.style.cursor = 'grab';
  });

  renderer.domElement.addEventListener('pointerleave', function () {
    pointerInside = false;
    if (!dragging) HERO.hover(null);
  });

  renderer.domElement.style.cursor = 'grab';

  let kbApt = null;
  container.addEventListener('focus', function () {
    kbApt = aptByIndex[indexById.get(HERO.getState().pinnedId)] || freeApts[0] || aptByIndex[0];
    HERO.hover(kbApt.id);
    showFocusOutline();
  });
  container.addEventListener('blur', function () {
    kbApt = null;
    focusOutline.visible = false;
    HERO.hover(null);
  });
  function showFocusOutline() {
    if (!kbApt) return;
    focusOutline.position.set(winX(kbApt.col), winY(kbApt.floor), windowZ(kbApt) + 0.16);
    focusOutline.visible = true;
  }
  container.addEventListener('keydown', function (event) {
    if (!kbApt) return;
    let floor = kbApt.floor;
    let col = kbApt.col;
    if (event.key === 'ArrowLeft') col = col > 1 ? col - 1 : COLS;
    else if (event.key === 'ArrowRight') col = col < COLS ? col + 1 : 1;
    else if (event.key === 'ArrowUp') floor = Math.min(FLOORS, floor + 1);
    else if (event.key === 'ArrowDown') floor = Math.max(1, floor - 1);
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      HERO.togglePin(kbApt.id);
      return;
    } else return;
    event.preventDefault();
    kbApt = aptByIndex[indexById.get('f' + floor + '-c' + col)];
    HERO.hover(kbApt.id);
    showFocusOutline();
  });

  /* ---------- Время суток ---------- */

  const MODES = {
    day: {
      sky: [0xEDE1CE, 0xC7D1CF, 0x8FA39E],
      sunColor: 0xEFE6D5, sunInt: 2.2, sunPos: new THREE.Vector3(60, 110, 40),
      hemiSky: 0xD2DAD8, hemiGround: 0x6A9A7E, hemiInt: 1.0,
      fog: 0xE6EBEA, fogNear: 110, fogFar: 240, exposure: 1.05,
      orbPos: new THREE.Vector3(120, 150, 60), orbColor: 0xF1E9DA, orbGlow: 0.25,
      lampGlow: 0.08, stars: 0, glow: 0.12, ambInt: 0.45, fillInt: 0.5
    },
    sunset: {
      sky: [0xDBC59E, 0xCFB17D, 0x577D74],
      sunColor: 0xD4BA8C, sunInt: 1.8, sunPos: new THREE.Vector3(70, 30, 45),
      hemiSky: 0xD1B583, hemiGround: 0x4E765F, hemiInt: 0.7,
      fog: 0xD3B787, fogNear: 95, fogFar: 215, exposure: 1.08,
      orbPos: new THREE.Vector3(150, 52, 85), orbColor: 0xE5D5B9, orbGlow: 0.35,
      lampGlow: 0.3, stars: 0, glow: 0.3, ambInt: 0.32, fillInt: 0.35
    },
    night: {
      sky: [0x2B3E39, 0x1C2825, 0x111917],
      sunColor: 0xA5B6B2, sunInt: 0.35, sunPos: new THREE.Vector3(-40, 60, 25),
      hemiSky: 0x4A6A62, hemiGround: 0x17211E, hemiInt: 0.25,
      fog: 0x182320, fogNear: 70, fogFar: 170, exposure: 1.0,
      orbPos: new THREE.Vector3(-90, 110, -120), orbColor: 0xECF0EF, orbGlow: 0.25,
      lampGlow: 0.5, stars: 0.8, glow: 0.55, ambInt: 0.16, fillInt: 0.12
    }
  };

  const modeButtons = Array.from(document.querySelectorAll('.scene-modes__btn'));
  const modesBox = document.getElementById('scene-modes');
  if (modesBox) modesBox.hidden = false;

  let modeT = 1;
  let skyFrom = skyCur.slice();
  let skyTo = skyCur.slice();
  const fromP = {};
  let toP = MODES.sunset;

  function snapshot() {
    fromP.sunColor = sun.color.clone();
    fromP.sunInt = sun.intensity;
    fromP.sunPos = sun.position.clone();
    fromP.hemiSky = hemi.color.clone();
    fromP.hemiGround = hemi.groundColor.clone();
    fromP.hemiInt = hemi.intensity;
    fromP.fog = scene.fog.color.clone();
    fromP.fogNear = scene.fog.near;
    fromP.fogFar = scene.fog.far;
    fromP.exposure = renderer.toneMappingExposure;
    fromP.orbPos = sunBall.position.clone();
    fromP.orbColor = sunBall.material.color.clone();
    fromP.orbGlow = orbGlow.material.opacity;
    fromP.lampGlow = smallGlows.length ? smallGlows[0].material.opacity : 0.3;
    fromP.stars = starsMat.opacity;
    fromP.glow = glowFactor;
    fromP.amb = ambient.intensity;
    fromP.fillI = fill.intensity;
  }

  const cB = new THREE.Color();
  function lerpColor(target, from, toHex, k) {
    cB.set(toHex);
    target.copy(from).lerp(cB, k);
  }

  function applyModeFrame(k) {
    for (let i = 0; i < skyCur.length; i++) {
      skyCur[i] = skyFrom[i] + (skyTo[i] - skyFrom[i]) * k;
    }
    skyGeo.attributes.color.needsUpdate = true;
    lerpColor(sun.color, fromP.sunColor, toP.sunColor, k);
    sun.intensity = fromP.sunInt + (toP.sunInt - fromP.sunInt) * k;
    sun.position.lerpVectors(fromP.sunPos, toP.sunPos, k);
    lerpColor(hemi.color, fromP.hemiSky, toP.hemiSky, k);
    lerpColor(hemi.groundColor, fromP.hemiGround, toP.hemiGround, k);
    hemi.intensity = fromP.hemiInt + (toP.hemiInt - fromP.hemiInt) * k;
    lerpColor(scene.fog.color, fromP.fog, toP.fog, k);
    scene.fog.near = fromP.fogNear + (toP.fogNear - fromP.fogNear) * k;
    scene.fog.far = fromP.fogFar + (toP.fogFar - fromP.fogFar) * k;
    renderer.toneMappingExposure = fromP.exposure + (toP.exposure - fromP.exposure) * k;
    sunBall.position.lerpVectors(fromP.orbPos, toP.orbPos, k);
    lerpColor(sunBall.material.color, fromP.orbColor, toP.orbColor, k);
    orbGlow.position.copy(sunBall.position);
    orbGlow.material.opacity = fromP.orbGlow + (toP.orbGlow - fromP.orbGlow) * k;
    orbGlow.material.color.copy(sunBall.material.color);
    const lampO = fromP.lampGlow + (toP.lampGlow - fromP.lampGlow) * k;
    smallGlows.forEach(function (s) { s.material.opacity = lampO; });
    starsMat.opacity = fromP.stars + (toP.stars - fromP.stars) * k;
    stars.visible = starsMat.opacity > 0.01;
    ambient.intensity = fromP.amb + (toP.ambInt - fromP.amb) * k;
    fill.intensity = fromP.fillI + (toP.fillInt - fromP.fillI) * k;
    glowFactor = fromP.glow + (toP.glow - fromP.glow) * k;
    syncWindows();
  }

  function setMode(name) {
    toP = MODES[name];
    snapshot();
    skyFrom = skyCur.slice();
    skyTo = computeSkyColors(toP.sky[0], toP.sky[1], toP.sky[2]);
    modeT = (reduceMotion || isMobile) ? 1 : 0;
    if (modeT === 1) {
      applyModeFrame(1);
      regenEnv();
    }
    modeButtons.forEach(function (b) {
      const active = b.dataset.mode === name;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  modeButtons.forEach(function (b) {
    b.addEventListener('click', function () { setMode(b.dataset.mode); });
  });

  /* ---------- Размер, видимость, цикл ---------- */

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return;
    const pr = Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  if ('ResizeObserver' in window) {
    new ResizeObserver(resize).observe(container);
  } else {
    window.addEventListener('resize', resize);
  }
  resize();

  let visible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
    }, { threshold: 0 }).observe(container);
  }

  const clock = new THREE.Clock();
  function frame() {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.1);
    const t = clock.elapsedTime;

    if (introT < 1) introT = Math.min(1, introT + dt / INTRO_LEN);
    yaw += (tYaw - yaw) * 0.08;
    pitch += (tPitch - pitch) * 0.08;

    // Мягкое приближение к закреплённому окну и возврат обратно
    const desiredTarget = focusPos ? focusTmp.copy(BASE_TARGET).lerp(focusPos, 0.6) : BASE_TARGET;
    const desiredR = focusPos ? 30 : R0;
    const fk = reduceMotion ? 1 : 0.06;
    curTarget.lerp(desiredTarget, fk);
    curRadius += (desiredR - curRadius) * fk;
    updateCamera();

    if (!reduceMotion) {
      jibGroup.rotation.y = 0.5 + Math.sin(t * 0.15) * 0.5;
    }

    if (modeT < 1) {
      modeT = Math.min(1, modeT + dt / 0.9);
      applyModeFrame(easeOutCubic(modeT));
      if (modeT >= 1) regenEnv();
    }

    if (hoverPending && !dragging && pointerInside) {
      hoverPending = false;
      const apt = pickWindow(ndc.x, ndc.y);
      HERO.hover(apt ? apt.id : null);
      renderer.domElement.style.cursor = apt ? 'pointer' : 'grab';
    }

    placeActions();
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
})();
