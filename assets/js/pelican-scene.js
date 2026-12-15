// Subtle animated 3D Pelican 1600 deployment kit scene for the Doctrine tile.
// Loads actual CAD assets (8× lurker.glb with SMA ports + 4× tripwire.glb + stowed antennas)
// seated in precision CNC-cut EVA foam pockets, plus a powered-off ruggedized iPad in the lid.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function buildStudioEnv(renderer) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x060708);

  const addPanel = (w, h, color, intensity, pos, lookAt = [0, 0, 0]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide,
      })
    );
    m.position.set(...pos);
    m.lookAt(...lookAt);
    envScene.add(m);
  };

  addPanel(70, 50, 0xf8faff, 2.8, [-6, 54, 14]);
  addPanel(36, 26, 0xe8f0fc, 2.4, [-54, 28, 28]);
  addPanel(34, 22, 0xf0f2f6, 1.5, [54, 24, 10]);
  addPanel(55, 20, 0xb0bac8, 1.1, [0, 16, 62]);
  addPanel(46, 16, 0xd8e4f5, 0.9, [0, 22, -58]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();
  return tex;
}

function makeNoiseTexture(size, contrast, scale = 1, repeat = 4) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  let seed = 1337;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, 128 + (rand() - 0.5) * 255 * contrast));
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  if (scale > 1) {
    const c2 = document.createElement('canvas');
    c2.width = c2.height = size;
    const ctx2 = c2.getContext('2d');
    ctx2.filter = `blur(${scale}px)`;
    ctx2.drawImage(c, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(c2, 0, 0);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

function makeFoamTextures() {
  const size = 512;
  const cBump = document.createElement('canvas');
  cBump.width = cBump.height = size;
  const ctxB = cBump.getContext('2d');
  const imgB = ctxB.createImageData(size, size);

  const cColor = document.createElement('canvas');
  cColor.width = cColor.height = size;
  const ctxC = cColor.getContext('2d');
  const imgC = ctxC.createImageData(size, size);

  let seed = 4242;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < imgB.data.length; i += 4) {
    const r = rand();
    let b = 128 + (rand() - 0.5) * 140;
    let col = 34 + (rand() - 0.5) * 14;
    if (r < 0.09) { b -= 75; col -= 12; }
    else if (r > 0.95) { b += 65; col += 14; }
    b = Math.max(0, Math.min(255, b));
    col = Math.max(12, Math.min(68, col));
    imgB.data[i] = imgB.data[i + 1] = imgB.data[i + 2] = b;
    imgB.data[i + 3] = 255;
    imgC.data[i] = col; imgC.data[i + 1] = col + 1; imgC.data[i + 2] = col + 3;
    imgC.data[i + 3] = 255;
  }
  ctxB.putImageData(imgB, 0, 0);
  ctxC.putImageData(imgC, 0, 0);

  const bump = new THREE.CanvasTexture(cBump);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(9, 7);

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 7);
  return { map, bump };
}

function makeTableTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181a1d';
  ctx.fillRect(0, 0, size, size);
  let seed = 9001;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 420; i++) {
    const x = rand() * size, y = rand() * size, rad = 14 + rand() * 64;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    const shade = rand() > 0.5 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.04)';
    g.addColorStop(0, shade);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function roundedRectPath(w, h, r, cx = 0, cy = 0, ccw = false) {
  const p = new THREE.Path();
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const y0 = cy - h / 2, y1 = cy + h / 2;
  const rad = Math.min(r, w / 2, h / 2);
  if (!ccw) {
    p.moveTo(x0 + rad, y0);
    p.lineTo(x1 - rad, y0);
    p.quadraticCurveTo(x1, y0, x1, y0 + rad);
    p.lineTo(x1, y1 - rad);
    p.quadraticCurveTo(x1, y1, x1 - rad, y1);
    p.lineTo(x0 + rad, y1);
    p.quadraticCurveTo(x0, y1, x0, y1 - rad);
    p.lineTo(x0, y0 + rad);
    p.quadraticCurveTo(x0, y0, x0 + rad, y0);
  } else {
    p.moveTo(x0 + rad, y0);
    p.quadraticCurveTo(x0, y0, x0, y0 + rad);
    p.lineTo(x0, y1 - rad);
    p.quadraticCurveTo(x0, y1, x0 + rad, y1);
    p.lineTo(x1 - rad, y1);
    p.quadraticCurveTo(x1, y1, x1, y1 - rad);
    p.lineTo(x1, y0 + rad);
    p.quadraticCurveTo(x1, y0, x1 - rad, y0);
    p.lineTo(x0 + rad, y0);
  }
  return p;
}

function roundedRectShape(w, h, r, cx = 0, cy = 0) {
  const s = new THREE.Shape();
  s.curves.push(...roundedRectPath(w, h, r, cx, cy, false).curves);
  return s;
}

function cutoutWithFingerNotches(w, h, r, cx, cy, notchAxis = 'x', notchR = 1.1) {
  const p = new THREE.Path();
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const y0 = cy - h / 2, y1 = cy + h / 2;
  const rad = Math.min(r, w / 2, h / 2);
  p.moveTo(x0 + rad, y0);
  if (notchAxis === 'y') {
    p.lineTo(cx - notchR, y0);
    p.absarc(cx, y0, notchR, Math.PI, 0, false);
    p.lineTo(x1 - rad, y0);
  } else {
    p.lineTo(x1 - rad, y0);
  }
  p.quadraticCurveTo(x1, y0, x1, y0 + rad);
  if (notchAxis === 'x') {
    p.lineTo(x1, cy - notchR);
    p.absarc(x1, cy, notchR, -Math.PI / 2, Math.PI / 2, true);
    p.lineTo(x1, y1 - rad);
  } else {
    p.lineTo(x1, y1 - rad);
  }
  p.quadraticCurveTo(x1, y1, x1 - rad, y1);
  if (notchAxis === 'y') {
    p.lineTo(cx + notchR, y1);
    p.absarc(cx, y1, notchR, 0, Math.PI, false);
    p.lineTo(x0 + rad, y1);
  } else {
    p.lineTo(x0 + rad, y1);
  }
  p.quadraticCurveTo(x0, y1, x0, y1 - rad);
  if (notchAxis === 'x') {
    p.lineTo(x0, cy + notchR);
    p.absarc(x0, cy, notchR, Math.PI / 2, -Math.PI / 2, true);
    p.lineTo(x0, y0 + rad);
  } else {
    p.lineTo(x0, y0 + rad);
  }
  p.quadraticCurveTo(x0, y0, x0 + rad, y0);
  return p;
}

// Detailed threaded brass SMA female antenna connector port (matching Tripwire's SMA hardware)
function makeSmaPort(brassMat, darkMat) {
  const g = new THREE.Group();
  // Mounting washer / flange
  const washer = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 0.14, 16), brassMat);
  washer.position.y = 0.07;
  g.add(washer);
  // Hexagonal lock nut
  const hexNut = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.24, 6), brassMat);
  hexNut.position.y = 0.24;
  g.add(hexNut);
  // Threaded barrel with subtle thread rings
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.62, 18), brassMat);
  barrel.position.y = 0.62;
  g.add(barrel);
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.025, 6, 16), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.44 + i * 0.12;
    g.add(ring);
  }
  // Recessed dark dielectric bore + center gold contact pin
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.12, 14), darkMat);
  bore.position.y = 0.89;
  g.add(bore);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 10), brassMat);
  pin.position.y = 0.90;
  g.add(pin);
  return g;
}

export function initPelicanScene(container, options = {}) {
  const canvas = container.querySelector('canvas');
  if (!canvas) return null;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: Boolean(options.preserveDrawingBuffer),
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0c0e);
  scene.fog = new THREE.FogExp2(0x0b0c0e, 0.0052);
  scene.environment = buildStudioEnv(renderer);

  const camera = new THREE.PerspectiveCamera(32, 16 / 10, 0.5, 400);

  const polymerBump = makeNoiseTexture(512, 0.55, 0.6, 5);
  const { map: foamColorMap, bump: foamBump } = makeFoamTextures();
  const sensorBump = makeNoiseTexture(256, 0.48, 0.4, 7);
  const tableTex = makeTableTexture();

  const mats = {
    pelicanShell: new THREE.MeshStandardMaterial({
      color: 0x16181b, roughness: 0.46, metalness: 0.08,
      bumpMap: polymerBump, bumpScale: 0.11,
    }),
    pelicanRib: new THREE.MeshStandardMaterial({
      color: 0x131518, roughness: 0.42, metalness: 0.10,
      bumpMap: polymerBump, bumpScale: 0.08,
    }),
    pelicanRubber: new THREE.MeshStandardMaterial({
      color: 0x0c0d0f, roughness: 0.85, metalness: 0.02,
    }),
    latchBody: new THREE.MeshStandardMaterial({
      color: 0x15171a, roughness: 0.40, metalness: 0.12,
      bumpMap: polymerBump, bumpScale: 0.06,
    }),
    steelPin: new THREE.MeshStandardMaterial({
      color: 0xbac2ca, roughness: 0.24, metalness: 0.94,
    }),
    foamTop: new THREE.MeshStandardMaterial({
      map: foamColorMap, roughness: 0.92, metalness: 0.0,
      bumpMap: foamBump, bumpScale: 0.42,
    }),
    foamCavity: new THREE.MeshStandardMaterial({
      color: 0x101215, roughness: 0.96, metalness: 0.0,
      bumpMap: foamBump, bumpScale: 0.28,
    }),
    foamLid: new THREE.MeshStandardMaterial({
      map: foamColorMap, color: 0xd0d4da, roughness: 0.92, metalness: 0.0,
      bumpMap: foamBump, bumpScale: 0.38,
    }),
    sensorBody: new THREE.MeshStandardMaterial({
      color: 0x26292d, roughness: 0.50, metalness: 0.16,
      bumpMap: sensorBump, bumpScale: 0.06,
    }),
    sensorSteel: new THREE.MeshStandardMaterial({ color: 0xa4abb4, roughness: 0.28, metalness: 0.92 }),
    sensorBrass: new THREE.MeshStandardMaterial({ color: 0xc2a45c, roughness: 0.28, metalness: 0.92 }),
    sensorBlack: new THREE.MeshStandardMaterial({ color: 0x131517, roughness: 0.42, metalness: 0.14 }),
    sensorMirror: new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.10, metalness: 1.0 }),
    sensorLens: new THREE.MeshStandardMaterial({ color: 0x3b3f44, roughness: 0.18, metalness: 0.0, transparent: true, opacity: 0.92 }),
    // Clean, powered-off iPad materials (dark anodized aluminum + glossy obsidian glass)
    ipadChassis: new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.28, metalness: 0.80 }),
    ipadBumper: new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.72, metalness: 0.08 }),
    ipadScreenOff: new THREE.MeshPhysicalMaterial({
      color: 0x07080a,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.9,
    }),
    strap: new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.88, metalness: 0.0 }),
  };

  function pickSensorMat(srcName = '', meshName = '', variant) {
    const n = (srcName + ' ' + meshName).toLowerCase();
    if (variant === 'lurker') return mats.sensorBody;
    if (n.includes('messing') || n.includes('nut')) return mats.sensorBrass;
    if (n.includes('bolt') || n.includes('stahl')) return mats.sensorSteel;
    if (n.includes('spiegel') || n.includes('reflector')) return mats.sensorMirror;
    if (n.includes('antenne')) return mats.sensorBlack;
    if (n.includes('pir_') && !n.includes('rear') && !n.includes('meshed')) return mats.sensorLens;
    return mats.sensorBody;
  }

  // Lighting
  const keyLight = new THREE.DirectionalLight(0xf8faff, 2.5);
  keyLight.position.set(-34, 68, 42);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -52;
  keyLight.shadow.camera.right = 52;
  keyLight.shadow.camera.top = 56;
  keyLight.shadow.camera.bottom = -52;
  keyLight.shadow.camera.near = 10;
  keyLight.shadow.camera.far = 180;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.06;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xdce6f5, 1.05);
  fillLight.position.set(46, 38, 32);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xeef3fa, 0.85);
  rimLight.position.set(18, 34, -48);
  scene.add(rimLight);

  const frontFill = new THREE.DirectionalLight(0xdce4f0, 0.72);
  frontFill.position.set(-8, 16, 78);
  scene.add(frontFill);

  scene.add(new THREE.HemisphereLight(0x3a4350, 0x0e1014, 0.7));

  // Studio slate tabletop
  const table = new THREE.Mesh(
    new THREE.PlaneGeometry(360, 360),
    new THREE.MeshStandardMaterial({
      map: tableTex, roughness: 0.76, metalness: 0.06,
      bumpMap: polymerBump, bumpScale: 0.04,
    })
  );
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);

  // Pelican 1600 Case Geometry (cm)
  const INNER_W = 54.0, INNER_D = 43.0;
  const WALL = 2.0;
  const OUTER_W = INNER_W + WALL * 2;
  const OUTER_D = INNER_D + WALL * 2;
  const BASE_H = 14.5;
  const LID_H = 5.4;

  const caseGroup = new THREE.Group();
  scene.add(caseGroup);

  const bottomPlate = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedRectShape(OUTER_W - 0.6, OUTER_D - 0.6, 3.2), {
      depth: 1.6, bevelEnabled: true, bevelThickness: 0.45, bevelSize: 0.45, bevelSegments: 4,
    }),
    mats.pelicanShell
  );
  bottomPlate.rotation.x = Math.PI / 2;
  bottomPlate.position.y = 2.05;
  caseGroup.add(bottomPlate);

  const wallShape = roundedRectShape(OUTER_W, OUTER_D, 3.4);
  wallShape.holes.push(roundedRectPath(INNER_W, INNER_D, 2.0, 0, 0, true));
  const baseWalls = new THREE.Mesh(
    new THREE.ExtrudeGeometry(wallShape, {
      depth: BASE_H - 2.0, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.3, bevelSegments: 3,
    }),
    mats.pelicanShell
  );
  baseWalls.rotation.x = Math.PI / 2;
  baseWalls.position.y = BASE_H - 0.35;
  caseGroup.add(baseWalls);

  const lipShape = roundedRectShape(OUTER_W + 1.0, OUTER_D + 1.0, 3.7);
  lipShape.holes.push(roundedRectPath(INNER_W + 0.4, INNER_D + 0.4, 2.1, 0, 0, true));
  const baseLip = new THREE.Mesh(
    new THREE.ExtrudeGeometry(lipShape, {
      depth: 1.1, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.22, bevelSegments: 3,
    }),
    mats.pelicanRib
  );
  baseLip.rotation.x = Math.PI / 2;
  baseLip.position.y = BASE_H + 0.1;
  caseGroup.add(baseLip);

  const oRingShape = roundedRectShape(INNER_W + 1.65, INNER_D + 1.65, 2.45);
  oRingShape.holes.push(roundedRectPath(INNER_W + 0.95, INNER_D + 0.95, 2.2, 0, 0, true));
  const oRing = new THREE.Mesh(
    new THREE.ExtrudeGeometry(oRingShape, {
      depth: 0.35, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.1, bevelSegments: 3,
    }),
    mats.pelicanRubber
  );
  oRing.rotation.x = Math.PI / 2;
  oRing.position.y = BASE_H + 0.42;
  caseGroup.add(oRing);

  const addVertRib = (x, z, w, d, h) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.pelicanRib);
    m.position.set(x, 1.8 + h / 2, z);
    caseGroup.add(m);
  };
  [-22, -16, -10, 10, 16, 22].forEach((x) => {
    addVertRib(x, OUTER_D / 2 + 0.35, 1.35, 0.95, BASE_H - 2.6);
    addVertRib(x, -OUTER_D / 2 - 0.35, 1.35, 0.95, BASE_H - 2.6);
  });
  [-15, -7.5, 0, 7.5, 15].forEach((z) => {
    addVertRib(-OUTER_W / 2 - 0.35, z, 0.95, 1.35, BASE_H - 2.6);
    addVertRib(OUTER_W / 2 + 0.35, z, 0.95, 1.35, BASE_H - 2.6);
  });

  function makePelicanLatch(xPos) {
    const g = new THREE.Group();
    g.position.set(xPos, BASE_H - 1.5, OUTER_D / 2 + 0.95);
    [-2.5, 2.5].forEach((dx) => {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.95, 7.6, 2.4), mats.pelicanRib);
      cheek.position.set(dx, -2.5, 0.1);
      g.add(cheek);
    });
    const latchFlap = new THREE.Group();
    latchFlap.position.set(0, -1.6, 0.7);
    latchFlap.rotation.x = 0.24;
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.7, 5.8, 1.15), mats.latchBody);
    body.position.set(0, -1.2, 0.2);
    latchFlap.add(body);
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.32, 0.35), mats.pelicanRubber);
      rib.position.set(0, -2.8 + i * 0.72, 0.8);
      latchFlap.add(rib);
    }
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 5.4, 12), mats.steelPin);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(0, 0.9, 0.1);
    latchFlap.add(pin);
    g.add(latchFlap);
    return g;
  }
  caseGroup.add(makePelicanLatch(-18.5));
  caseGroup.add(makePelicanLatch(18.5));

  [-12.8, 12.8].forEach((x) => {
    const hasp = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.2, 1.7), mats.pelicanRib);
    hasp.position.set(x, BASE_H - 0.6, OUTER_D / 2 + 0.95);
    caseGroup.add(hasp);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.16, 10, 20), mats.steelPin);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, BASE_H + 0.45, OUTER_D / 2 + 1.25);
    caseGroup.add(ring);
  });

  const valveGroup = new THREE.Group();
  valveGroup.position.set(-8.6, 8.2, OUTER_D / 2 + 0.55);
  const valveRing = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.55, 0.85, 24), mats.latchBody);
  valveRing.rotation.x = Math.PI / 2;
  valveGroup.add(valveRing);
  const valveCore = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.92, 20), mats.steelPin);
  valveCore.rotation.x = Math.PI / 2;
  valveGroup.add(valveCore);
  caseGroup.add(valveGroup);

  const handleGroup = new THREE.Group();
  handleGroup.position.set(0, 9.6, OUTER_D / 2 + 0.85);
  [-7.6, 7.6].forEach((dx) => {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.8, 2.2), mats.pelicanRib);
    bracket.position.set(dx, 0, 0.2);
    handleGroup.add(bracket);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.6, 12), mats.steelPin);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(dx, 0.2, 0.85);
    handleGroup.add(pin);
  });
  const handleSwing = new THREE.Group();
  handleSwing.position.set(0, 0.2, 0.85);
  handleSwing.rotation.x = 0.75;
  [-6.6, 6.6].forEach((dx) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.35, 5.2), mats.pelicanShell);
    arm.position.set(dx, 0, 2.6);
    handleSwing.add(arm);
  });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 14.2, 18), mats.pelicanRubber);
  grip.rotation.z = Math.PI / 2;
  grip.position.set(0, 0, 5.1);
  handleSwing.add(grip);
  handleGroup.add(handleSwing);
  caseGroup.add(handleGroup);

  [-19, 0, 19].forEach((x) => {
    const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 6.2, 16), mats.pelicanRib);
    knuckle.rotation.z = Math.PI / 2;
    knuckle.position.set(x, BASE_H + 0.1, -OUTER_D / 2 - 0.65);
    caseGroup.add(knuckle);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 7.2, 12), mats.steelPin);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(x, BASE_H + 0.1, -OUTER_D / 2 - 0.65);
    caseGroup.add(pin);
  });

  // Open Lid + Custom EVA Foam + Clean Powered-Off Ruggedized iPad
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, BASE_H + 0.2, -OUTER_D / 2 - 0.3);
  lidPivot.rotation.x = -Math.PI * 0.56;
  caseGroup.add(lidPivot);

  const lidLocal = new THREE.Group();
  lidLocal.position.set(0, 0, OUTER_D / 2 + 0.3);
  lidPivot.add(lidLocal);

  const lidTopPlate = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedRectShape(OUTER_W - 0.4, OUTER_D - 0.4, 3.2), {
      depth: 1.2, bevelEnabled: true, bevelThickness: 0.4, bevelSize: 0.4, bevelSegments: 4,
    }),
    mats.pelicanShell
  );
  lidTopPlate.rotation.x = Math.PI / 2;
  lidTopPlate.position.y = LID_H;
  lidLocal.add(lidTopPlate);

  const lidWallShape = roundedRectShape(OUTER_W, OUTER_D, 3.4);
  lidWallShape.holes.push(roundedRectPath(INNER_W, INNER_D, 2.0, 0, 0, true));
  const lidWalls = new THREE.Mesh(
    new THREE.ExtrudeGeometry(lidWallShape, {
      depth: LID_H - 0.6, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelSegments: 3,
    }),
    mats.pelicanShell
  );
  lidWalls.rotation.x = Math.PI / 2;
  lidWalls.position.y = LID_H - 0.6;
  lidLocal.add(lidWalls);

  [-20, -10, 0, 10, 20].forEach((x) => {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.75, OUTER_D - 5), mats.pelicanRib);
    rib.position.set(x, LID_H + 0.55, 0);
    lidLocal.add(rib);
  });

  const IPAD_W = 33.0, IPAD_H = 24.0;
  const lidFoamShape = roundedRectShape(INNER_W - 0.3, INNER_D - 0.3, 1.8);
  lidFoamShape.holes.push(cutoutWithFingerNotches(IPAD_W + 0.7, IPAD_H + 0.7, 1.2, 0, 0, 'x', 1.5));
  const lidFoam = new THREE.Mesh(
    new THREE.ExtrudeGeometry(lidFoamShape, {
      depth: 2.4, bevelEnabled: true, bevelThickness: 0.18, bevelSize: 0.16, bevelSegments: 2,
    }),
    mats.foamLid
  );
  lidFoam.rotation.x = Math.PI / 2;
  lidFoam.position.y = 2.6;
  lidLocal.add(lidFoam);

  const lidBackFoam = new THREE.Mesh(
    new THREE.BoxGeometry(INNER_W - 0.6, 1.6, INNER_D - 0.6),
    mats.foamCavity
  );
  lidBackFoam.position.y = 3.6;
  lidLocal.add(lidBackFoam);

  // Powered-off ruggedized iPad (clean dark glass catching studio softbox reflections)
  const ipadGroup = new THREE.Group();
  ipadGroup.position.set(0, 1.6, 0);
  const ipadBumper = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedRectShape(IPAD_W, IPAD_H, 1.3), {
      depth: 1.15, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 3,
    }),
    mats.ipadBumper
  );
  ipadBumper.rotation.x = Math.PI / 2;
  ipadBumper.position.y = 0.25;
  ipadGroup.add(ipadBumper);

  const ipadBezel = new THREE.Mesh(
    new THREE.BoxGeometry(IPAD_W - 1.0, 0.16, IPAD_H - 1.0),
    mats.ipadChassis
  );
  ipadBezel.position.y = -1.04;
  ipadGroup.add(ipadBezel);

  const ipadGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(IPAD_W - 2.0, IPAD_H - 2.0),
    mats.ipadScreenOff
  );
  ipadGlass.rotation.x = Math.PI / 2;
  ipadGlass.position.y = -1.16;
  ipadGroup.add(ipadGlass);

  // Subtle front camera dot in bezel (authentic iPad Pro look while screen is off)
  const camDot = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 16),
    new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.1, metalness: 0.8 })
  );
  camDot.rotation.x = Math.PI / 2;
  camDot.position.set(0, -1.18, IPAD_H / 2 - 1.45);
  ipadGroup.add(camDot);

  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.22, 1.7), mats.strap);
    strap.position.set(sx * (IPAD_W / 2 - 1.1), -1.24, sz * (IPAD_H / 2 - 1.1));
    strap.rotation.y = sx * sz * (Math.PI / 4);
    ipadGroup.add(strap);
  });
  lidLocal.add(ipadGroup);

  // Precision CNC-Cut EVA Foam Insert
  const LURKER_COLS = [-19.4, -8.4, 2.6, 13.6];
  const LURKER_ROWS = [-13.2, -1.6];
  const LURKER_CUT_W = 9.0, LURKER_CUT_D = 9.3;

  const TRIPWIRE_COLS = [-17.4, -6.2, 5.0, 16.2];
  const TRIPWIRE_Z = 12.2;
  const TRIPWIRE_CUT_W = 7.1, TRIPWIRE_CUT_D = 14.0;

  const ANT_X = 22.2, ANT_Z = -7.4, ANT_W = 4.2, ANT_D = 20.6;

  const FOAM_TOP_Y = BASE_H - 0.65;
  const FOAM_LAYER_THICK = 7.2;

  const foamShape = roundedRectShape(INNER_W - 0.25, INNER_D - 0.25, 1.9);
  for (const rz of LURKER_ROWS) {
    for (const cx of LURKER_COLS) {
      foamShape.holes.push(cutoutWithFingerNotches(LURKER_CUT_W, LURKER_CUT_D, 1.1, cx, rz, 'x', 1.05));
    }
  }
  for (const cx of TRIPWIRE_COLS) {
    foamShape.holes.push(cutoutWithFingerNotches(TRIPWIRE_CUT_W, TRIPWIRE_CUT_D, 0.9, cx, TRIPWIRE_Z, 'x', 1.0));
  }
  foamShape.holes.push(cutoutWithFingerNotches(ANT_W, ANT_D, 0.8, ANT_X, ANT_Z, 'y', 0.9));

  const mainFoam = new THREE.Mesh(
    new THREE.ExtrudeGeometry(foamShape, {
      depth: FOAM_LAYER_THICK, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.14, bevelSegments: 2,
    }),
    mats.foamTop
  );
  mainFoam.rotation.x = Math.PI / 2;
  mainFoam.position.y = FOAM_TOP_Y;
  caseGroup.add(mainFoam);

  const lowerFoam = new THREE.Mesh(
    new THREE.BoxGeometry(INNER_W - 0.4, FOAM_TOP_Y - FOAM_LAYER_THICK - 1.5, INNER_D - 0.4),
    mats.foamCavity
  );
  lowerFoam.position.y = 1.5 + (FOAM_TOP_Y - FOAM_LAYER_THICK - 1.5) / 2;
  caseGroup.add(lowerFoam);

  caseGroup.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // Load CAD GLB Models
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  function prepareSensorModel(root, variant) {
    root.updateMatrixWorld(true);
    const antennaParts = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry = toCreasedNormals(o.geometry, Math.PI / 5);
      o.material = pickSensorMat(o.material?.name, o.name, variant);
      o.castShadow = true;
      o.receiveShadow = true;
      const b = new THREE.Box3().setFromObject(o);
      if (variant === 'lurker' && b.max.y > 6.3) {
        o.material = mats.sensorBlack;
        antennaParts.push(o);
      }
      if (variant === 'tripwire' && b.max.y > 0.070) {
        o.material = mats.sensorBlack;
        antennaParts.push(o);
      }
    });
    const detached = new THREE.Group();
    antennaParts.forEach((p) => {
      p.updateWorldMatrix(true, false);
      const worldMat = p.matrixWorld.clone();
      p.removeFromParent();
      p.matrix.copy(worldMat);
      p.matrix.decompose(p.position, p.quaternion, p.scale);
      detached.add(p);
    });
    return { body: root, antenna: detached };
  }

  const assetBase = options.assetBase ?? '';
  let ready = false;
  Promise.all([
    loader.loadAsync(`${assetBase}assets/models/lurker.glb`),
    loader.loadAsync(`${assetBase}assets/models/tripwire.glb`),
  ]).then(([lurkerGltf, tripwireGltf]) => {
    // --- 8× LURKER + Exposed Brass SMA Antenna Port ---
    const { body: lurkerProto, antenna: lurkerAntProto } = prepareSensorModel(lurkerGltf.scene, 'lurker');
    const lBox = new THREE.Box3().setFromObject(lurkerProto);
    const lCenter = lBox.getCenter(new THREE.Vector3());

    // Add realistic threaded brass SMA female port right at Lurker's exact antenna mount coordinates
    // (In lurker.glb CAD coords, the antenna axis sits at x = -1.524, z = -0.988, emerging from top housing y = 5.75)
    const smaPort = makeSmaPort(mats.sensorBrass, mats.sensorBlack);
    smaPort.position.set(-1.524, 5.75, -0.988);
    smaPort.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    lurkerProto.add(smaPort);

    const lurkerPivot = new THREE.Group();
    lurkerProto.position.set(-lCenter.x, 0, -lCenter.z);
    lurkerPivot.add(lurkerProto);

    for (const rz of LURKER_ROWS) {
      for (const cx of LURKER_COLS) {
        const inst = lurkerPivot.clone();
        inst.rotation.y = Math.PI * 0.5;
        inst.position.set(cx, FOAM_TOP_Y - 4.3, rz);
        caseGroup.add(inst);
      }
    }

    // Stowed whip antennas in right-side Antenna Bay
    const antBox = new THREE.Box3().setFromObject(lurkerAntProto);
    const antCenter = antBox.getCenter(new THREE.Vector3());
    const antPivot = new THREE.Group();
    lurkerAntProto.position.sub(antCenter);
    antPivot.add(lurkerAntProto);
    for (let i = 0; i < 6; i++) {
      const a = antPivot.clone();
      a.rotation.x = Math.PI / 2;
      const col = i % 3;
      const layer = Math.floor(i / 3);
      a.position.set(ANT_X - 1.15 + col * 1.15, FOAM_TOP_Y - 2.6 + layer * 1.3, ANT_Z);
      caseGroup.add(a);
    }

    // --- 4× TRIPWIRE ---
    const { body: tripProto } = prepareSensorModel(tripwireGltf.scene, 'tripwire');
    tripProto.scale.setScalar(100);
    tripProto.updateMatrixWorld(true);
    const tBox = new THREE.Box3().setFromObject(tripProto);
    const tCenter = tBox.getCenter(new THREE.Vector3());
    const tSize = tBox.getSize(new THREE.Vector3());

    const tripPivot = new THREE.Group();
    tripProto.position.set(-tCenter.x, -tBox.min.y, -tCenter.z);
    tripPivot.add(tripProto);

    for (const cx of TRIPWIRE_COLS) {
      const inst = tripPivot.clone();
      inst.rotation.y = Math.PI;
      inst.position.set(cx, FOAM_TOP_Y - (tSize.y - 2.7), TRIPWIRE_Z);
      caseGroup.add(inst);
    }

    ready = true;
    options.onReady?.();
    renderFrame(performance.now());
  }).catch((err) => {
    console.error('Pelican 3D scene load error:', err);
  });

  // Base hero camera framing + very subtle gentle drift animation
  const BASE_POS = new THREE.Vector3(-26, 76, 130);
  const BASE_TGT = new THREE.Vector3(0, 22.5, -4);
  const startTime = performance.now();

  let visible = true;
  let rafId = null;

  function resize() {
    const w = container.clientWidth || 800;
    const h = container.clientHeight || 500;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (ready) renderFrame(performance.now());
  }

  function renderFrame(now) {
    if (!options.externalCamera) {
      const elapsed = (now - startTime) * 0.001;
      if (!reduceMotion && options.animate !== false) {
        // Very subtle, slow, smooth floating camera drift (~16s period)
        const sx = Math.sin(elapsed * 0.38) * 5.2;
        const sy = Math.sin(elapsed * 0.27 + 0.9) * 2.0;
        const sz = Math.cos(elapsed * 0.31) * 2.8;
        camera.position.set(BASE_POS.x + sx, BASE_POS.y + sy, BASE_POS.z + sz);
      } else {
        camera.position.copy(BASE_POS);
      }
      camera.lookAt(BASE_TGT);
    }
    renderer.render(scene, camera);
  }

  function loop(now) {
    rafId = null;
    if (!visible) return;
    renderFrame(now);
    if (!reduceMotion && options.animate !== false) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function start() {
    if (!rafId && visible) rafId = requestAnimationFrame(loop);
  }

  new ResizeObserver(resize).observe(container);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
    else if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  }, { rootMargin: '120px' }).observe(container);

  resize();
  start();

  return { scene, camera, renderer, BASE_POS, BASE_TGT };
}

// Auto-mount any [data-pelican-scene] container on the page
document.querySelectorAll('[data-pelican-scene]').forEach((el) => {
  initPelicanScene(el, { animate: true });
});
