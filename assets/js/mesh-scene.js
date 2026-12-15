// SpiderMesh — simulated deployment scene.
// Terrain + road + treeline, Lurker (seismic) and Tripwire (PIR) nodes using the real models,
// range-based mesh links, and detection events that hop across the mesh.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const el = document.getElementById('mesh-scene');
if (el) init(el);

function init(el) {
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const ACCENT = new THREE.Color(css('--accent') || '#ff6a1f');
  const FG = new THREE.Color(css('--fg') || '#ecebe7');
  const BG = new THREE.Color(css('--bg') || '#0a0a0a');
  // Scenery colours; [dark, light] to match the page theme.
  const LIGHT = document.documentElement.classList.contains('light');
  const tone = (dark, light) => (LIGHT ? light : dark);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = matchMedia('(pointer: coarse)').matches;
  const statusEl = document.getElementById('scene-status');

  // ---------- Tunables ----------
  const LINK_RANGE = 30;        // max distance for a mesh link (scene units)
  const LURKER_RADIUS = 9;      // seismic detection radius
  const TRIP_RANGE = 16;        // PIR fan length
  const TRIP_FOV = THREE.MathUtils.degToRad(48);
  const HOP_DELAY = 0.32;       // seconds per mesh hop (visual only)
  const TRIP_MODEL_YAW = 0;     // rotate tripwire model so its lens faces +X of its local frame

  // Deterministic RNG so the scene looks the same every load.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // ---------- Renderer / scene ----------
  const canvas = el.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(BG, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(BG, 70, 150);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 400);
  const HOME = { pos: new THREE.Vector3(-12, 54, 90), target: new THREE.Vector3(0, 0, 0) };
  camera.position.copy(HOME.pos);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(HOME.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = Math.PI / 2 - 0.12;
  controls.autoRotate = !reduceMotion;
  controls.autoRotateSpeed = 0.35;
  controls.addEventListener('start', () => (controls.autoRotate = false));
  if (isTouch) {
    controls.enabled = false;
    canvas.style.touchAction = 'pan-y';
    el.addEventListener('click', () => { controls.enabled = true; canvas.style.touchAction = 'none'; el.classList.add('is-active'); });
    document.addEventListener('touchstart', (e) => {
      if (!el.contains(e.target)) { controls.enabled = false; canvas.style.touchAction = 'pan-y'; el.classList.remove('is-active'); }
    }, { passive: true });
  }

  scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(30, 60, 40);
  scene.add(sun);

  // ---------- Terrain ----------
  const roadZ = (x) => Math.sin(x * 0.045) * 9 + Math.sin(x * 0.11 + 1) * 2.5;
  const ROAD_HALF = 2.2;
  const smooth = (t) => t * t * (3 - 2 * t);
  function elevation(x, z) {
    let h = 2.2 * Math.sin(x * 0.05 + 0.8) * Math.cos(z * 0.06 + 0.3)
          + 1.2 * Math.cos(x * 0.09 - 1.0) * Math.sin(z * 0.08)
          + 0.4 * Math.sin(x * 0.17) * Math.cos(z * 0.13)
          + Math.max(0, (-z - 12) * 0.08); // rising ground behind the treeline
    h = h * 0.9 + 1.6;
    const d = Math.abs(z - roadZ(x)) - ROAD_HALF;
    const flat = 1.0;
    if (d <= 0) return flat;
    if (d < 9) return THREE.MathUtils.lerp(flat, h, smooth(d / 9));
    return h;
  }

  const W = 150, D = 110;
  const terrainGeo = new THREE.PlaneGeometry(W, D, 110, 80).rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, elevation(pos.getX(i), pos.getZ(i)));
  terrainGeo.computeVertexNormals();
  scene.add(new THREE.Mesh(terrainGeo, new THREE.MeshBasicMaterial({ color: tone(0x0d0e0f, 0xe9e7e2), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
  scene.add(new THREE.Mesh(terrainGeo, new THREE.MeshBasicMaterial({ color: tone(0x2c2e30, 0xc4c2bc), wireframe: true, transparent: true, opacity: 0.55 })));

  // Road: two edge lines + dashed centre.
  {
    const L = [], R = [], C = [];
    for (let x = -W / 2; x <= W / 2; x += 0.75) {
      const z = roadZ(x), y = 1.05;
      const dz = roadZ(x + 0.5) - roadZ(x - 0.5);
      const n = new THREE.Vector2(-dz, 1).normalize();
      L.push(new THREE.Vector3(x + n.x * ROAD_HALF, y, z + n.y * ROAD_HALF));
      R.push(new THREE.Vector3(x - n.x * ROAD_HALF, y, z - n.y * ROAD_HALF));
      C.push(new THREE.Vector3(x, y, z));
    }
    const edgeMat = new THREE.LineBasicMaterial({ color: tone(0x8a8c8e, 0x6f716f), transparent: true, opacity: 0.7 });
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(L), edgeMat));
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(R), edgeMat));
    const centre = new THREE.Line(new THREE.BufferGeometry().setFromPoints(C), new THREE.LineDashedMaterial({ color: tone(0x5a5c5e, 0x9c9a95), dashSize: 1, gapSize: 1.2 }));
    centre.computeLineDistances();
    scene.add(centre);
  }

  // Treeline (instanced low-poly cones, wire + solid).
  {
    const trees = [];
    for (let i = 0; i < 220 && trees.length < 90; i++) {
      const x = -68 + rand() * 136;
      const z = -48 + rand() * 30;
      if (Math.abs(z - roadZ(x)) < 8) continue;
      trees.push([x, z, 0.8 + rand() * 0.6]);
    }
    const cone = new THREE.ConeGeometry(1.5, 4.5, 6, 1, false).translate(0, 3.6, 0);
    const solid = new THREE.InstancedMesh(cone, new THREE.MeshBasicMaterial({ color: tone(0x0b0c0d, 0xdbd9d3) }), trees.length);
    const wireGeo = new THREE.EdgesGeometry(cone);
    const m = new THREE.Matrix4();
    const wireGroup = new THREE.Group();
    const wireMat = new THREE.LineBasicMaterial({ color: tone(0x4a4c4e, 0x8d8b86), transparent: true, opacity: 0.8 });
    trees.forEach(([x, z, s], i) => {
      m.compose(new THREE.Vector3(x, elevation(x, z) - 0.3, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
      solid.setMatrixAt(i, m);
      const w = new THREE.LineSegments(wireGeo, wireMat);
      w.applyMatrix4(m);
      wireGroup.add(w);
    });
    scene.add(solid, wireGroup);
  }

  // ---------- Tracks (things that trigger detections) ----------
  const footPath = new THREE.CatmullRomCurve3(
    [[-56, 36], [-34, 24], [-14, 14], [2, 2], [16, -10], [30, -22], [50, -40]]
      .map(([x, z]) => new THREE.Vector3(x, elevation(x, z) + 0.6, z))
  );
  const roadPath = new THREE.CatmullRomCurve3(
    Array.from({ length: 31 }, (_, i) => { const x = -72 + i * 4.8; return new THREE.Vector3(x, 1.6, roadZ(x)); })
  );
  const tracks = [
    { curve: footPath, period: 26, offset: 0, kind: 'Personnel', size: 0.55 },
    { curve: roadPath, period: 14, offset: 0.55, kind: 'Vehicle', size: 0.95 },
  ];
  tracks.forEach((t) => {
    t.mesh = new THREE.Mesh(new THREE.SphereGeometry(t.size, 16, 12), new THREE.MeshBasicMaterial({ color: ACCENT }));
    t.trail = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(t.curve.getPoints(200)),
      new THREE.LineDashedMaterial({ color: tone(0x3c3e40, 0xa8a6a0), dashSize: 0.6, gapSize: 0.8, transparent: true, opacity: 0.0 })
    );
    t.trail.computeLineDistances();
    scene.add(t.mesh, t.trail);
  });
  // Faint foot-trail through the field.
  tracks[0].trail.material.opacity = 0.9;

  // ---------- Nodes ----------
  const NODE_DEFS = [
    // Lurkers: along both road shoulders and out in the field.
    ['lurker', 'L-01', -46, roadZ(-46) + 5],
    ['lurker', 'L-02', -24, roadZ(-24) - 6],
    ['lurker', 'L-03', -2, roadZ(-2) + 5.5],
    ['lurker', 'L-04', 20, roadZ(20) - 6],
    ['lurker', 'L-05', 42, roadZ(42) + 5],
    ['lurker', 'L-06', -36, 30],
    ['lurker', 'L-07', -6, 26],
    ['lurker', 'L-08', 24, 22],
    // Tripwires: along the treeline, aimed across the foot trail.
    ['tripwire', 'T-01', -50, 20, footPath.getPointAt(0.12)],
    ['tripwire', 'T-02', 8, -14, footPath.getPointAt(0.55)],
    ['tripwire', 'T-03', 40, -16, footPath.getPointAt(0.8)],
    ['tripwire', 'T-04', -30, -18, new THREE.Vector3(-30, 0, -2)],
  ];

  const nodes = NODE_DEFS.map(([type, id, x, z, aim]) => {
    const y = elevation(x, z);
    const n = { type, id, pos: new THREE.Vector3(x, y, z), group: new THREE.Group(), heat: 0, cooldown: 0, ring: 0 };
    n.group.position.copy(n.pos);
    if (aim) n.yaw = Math.atan2(aim.z - z, aim.x - x);
    n.top = n.pos.clone().add(new THREE.Vector3(0, type === 'lurker' ? 3.8 : 2.4, 0)); // antenna tip (models are drawn oversized for legibility)
    scene.add(n.group);

    // Ground marker
    const ringGeo = new THREE.RingGeometry(1.1, 1.25, 40).rotateX(-Math.PI / 2);
    n.marker = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: FG.clone(), transparent: true, opacity: 0.6 }));
    n.marker.position.y = 0.12;
    n.group.add(n.marker);

    if (type === 'lurker') {
      // Conforming seismic pulse ring
      const SEG = 64;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 3), 3));
      n.pulse = new THREE.Line(g, new THREE.LineBasicMaterial({ color: FG.clone(), transparent: true, opacity: 0 }));
      n.pulse.userData.seg = SEG;
      n.pulse.frustumCulled = false;
      n.ring = rand();
      scene.add(n.pulse);
    } else {
      // PIR detection fan
      const fan = new THREE.Shape();
      fan.moveTo(0, 0);
      fan.absarc(0, 0, TRIP_RANGE, -TRIP_FOV / 2, TRIP_FOV / 2, false);
      fan.lineTo(0, 0);
      const fanGeo = new THREE.ShapeGeometry(fan, 24).rotateX(-Math.PI / 2);
      // conform fan vertices to terrain
      const fp = fanGeo.attributes.position;
      const c = Math.cos(-n.yaw), s = Math.sin(-n.yaw);
      for (let i = 0; i < fp.count; i++) {
        const lx = fp.getX(i), lz = fp.getZ(i);
        const wx = x + lx * c - lz * s, wz = z + lx * s + lz * c;
        fp.setY(i, elevation(wx, wz) - y + 0.15);
      }
      n.fan = new THREE.Mesh(fanGeo, new THREE.MeshBasicMaterial({ color: FG.clone(), transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }));
      n.fanEdge = new THREE.LineSegments(new THREE.EdgesGeometry(fanGeo), new THREE.LineBasicMaterial({ color: FG.clone(), transparent: true, opacity: 0.35 }));
      n.fan.rotation.y = n.fanEdge.rotation.y = -n.yaw;
      n.group.add(n.fan, n.fanEdge);
    }
    return n;
  });

  // ---------- Mesh links ----------
  const links = [];
  const adj = new Map(nodes.map((n) => [n, []]));
  function addLink(a, b) {
    const mid = a.top.clone().add(b.top).multiplyScalar(0.5);
    mid.y += a.top.distanceTo(b.top) * 0.14;
    const curve = new THREE.QuadraticBezierCurve3(a.top, mid, b.top);
    const mat = new THREE.LineBasicMaterial({ color: FG.clone(), transparent: true, opacity: 0.28 });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(32)), mat);
    const link = { a, b, curve, line, heat: 0 };
    links.push(link);
    adj.get(a).push({ node: b, link });
    adj.get(b).push({ node: a, link });
  }
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++)
      if (nodes[i].pos.distanceTo(nodes[j].pos) <= LINK_RANGE) addLink(nodes[i], nodes[j]);
  // Make sure nothing is isolated: connect any component to its nearest neighbour.
  (function ensureConnected() {
    const seen = new Set([nodes[0]]);
    const stack = [nodes[0]];
    while (stack.length) for (const { node } of adj.get(stack.pop())) if (!seen.has(node)) { seen.add(node); stack.push(node); }
    const rest = nodes.filter((n) => !seen.has(n));
    if (!rest.length) return;
    let best = null;
    for (const a of seen) for (const b of rest) {
      const d = a.pos.distanceTo(b.pos);
      if (!best || d < best.d) best = { a, b, d };
    }
    addLink(best.a, best.b);
    ensureConnected();
  })();
  const linkGroup = new THREE.Group();
  links.forEach((l) => linkGroup.add(l.line));
  scene.add(linkGroup);

  // ---------- Packets ----------
  const packets = [];
  const packetGeo = new THREE.SphereGeometry(0.32, 10, 8);
  function sendPacket(link, from, delay, alert) {
    const m = new THREE.Mesh(packetGeo, new THREE.MeshBasicMaterial({ color: alert ? ACCENT : FG, transparent: true }));
    m.visible = false;
    linkGroup.add(m);
    packets.push({ m, link, reverse: from !== link.a, t: -delay, dur: alert ? HOP_DELAY : 1.6, alert });
  }

  function flood(source, kind) {
    // Breadth-first relay from the detecting node; every node re-broadcasts once.
    const depth = new Map([[source, 0]]);
    const queue = [source];
    let maxDepth = 0;
    while (queue.length) {
      const n = queue.shift();
      for (const { node, link } of adj.get(n)) {
        if (depth.has(node)) continue;
        const d = depth.get(n) + 1;
        depth.set(node, d);
        maxDepth = Math.max(maxDepth, d);
        sendPacket(link, n, (d - 1) * HOP_DELAY, true);
        setTimeout(() => { node.heat = Math.max(node.heat, 0.6); }, d * HOP_DELAY * 1000);
        queue.push(node);
      }
    }
    source.heat = 1;
    if (statusEl) {
      statusEl.innerHTML = `<b>${kind} · ${source.id}</b> &nbsp;→&nbsp; ${depth.size - 1} nodes · ${maxDepth} hops`;
      clearTimeout(flood.t);
      flood.t = setTimeout(() => (statusEl.textContent = 'Monitoring'), 4200);
    }
  }

  // ---------- Load models into nodes ----------
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const nodeMat = new THREE.MeshStandardMaterial({ color: tone(0xd6d7d3, 0x35383b), roughness: 0.55, metalness: 0.1 });
  async function prepModel(url, up, height) {
    const gltf = await loader.loadAsync(url);
    const root = gltf.scene;
    root.traverse((o) => { if (o.isMesh) { o.geometry = toCreasedNormals(o.geometry, Math.PI / 5); o.material = nodeMat; } });
    if (up === 'z') root.rotation.x = -Math.PI / 2;
    const wrap = new THREE.Group();
    wrap.add(root);
    wrap.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(wrap);
    const size = box.getSize(new THREE.Vector3());
    const s = height / size.y;
    root.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    wrap.scale.setScalar(s);
    return wrap;
  }
  Promise.all([
    prepModel('assets/models/lurker.glb', 'y', 4.2),
    prepModel('assets/models/tripwire.glb', 'y', 2.6),
  ]).then(([lurker, trip]) => {
    nodes.forEach((n) => {
      const m = (n.type === 'lurker' ? lurker : trip).clone();
      if (n.type === 'tripwire') m.rotation.y = -n.yaw + TRIP_MODEL_YAW;
      n.group.add(m);
    });
    el.classList.add('is-loaded');
  }).catch(() => el.classList.add('is-loaded'));

  // ---------- Detection tests ----------
  function detects(n, p) {
    const dx = p.x - n.pos.x, dz = p.z - n.pos.z;
    const dist = Math.hypot(dx, dz);
    if (n.type === 'lurker') return dist < LURKER_RADIUS;
    if (dist > TRIP_RANGE) return false;
    const ang = Math.atan2(dz, dx) - n.yaw;
    return Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang))) < TRIP_FOV / 2;
  }

  // ---------- Controls ----------
  el.querySelector('[data-action="reset"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    camera.position.copy(HOME.pos);
    controls.target.copy(HOME.target);
    controls.autoRotate = !reduceMotion;
  });
  el.querySelector('[data-action="links"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    linkGroup.visible = !linkGroup.visible;
    e.currentTarget.setAttribute('aria-pressed', linkGroup.visible);
  });

  // ---------- Loop ----------
  let visible = false, raf = null, last = performance.now(), time = 0, heartbeat = 0;
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = el;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // pull back on tall/narrow screens so the whole deployment stays in frame
    camera.fov = w / h < 1 ? 58 : 38;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(el);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }, { rootMargin: '100px' }).observe(el);

  function start() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function frame(now) {
    raf = null;
    if (!visible) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += reduceMotion ? dt * 0.4 : dt;

    // Tracks + detections
    tracks.forEach((t) => {
      const u = ((time / t.period) + t.offset) % 1;
      t.curve.getPointAt(u, t.mesh.position);
      nodes.forEach((n) => {
        if (n.cooldown > 0) return;
        if (detects(n, t.mesh.position)) { n.cooldown = 6; flood(n, t.kind); }
      });
    });

    // Idle heartbeat packets so the mesh reads as alive
    heartbeat -= dt;
    if (heartbeat <= 0 && linkGroup.visible) {
      const l = links[Math.floor(rand() * links.length)];
      sendPacket(l, rand() < 0.5 ? l.a : l.b, 0, false);
      heartbeat = 0.35 + rand() * 0.6;
    }

    // Nodes
    nodes.forEach((n) => {
      n.cooldown = Math.max(0, n.cooldown - dt);
      n.heat = Math.max(0, n.heat - dt * 0.45);
      const c = n.marker.material.color.copy(FG).lerp(ACCENT, Math.min(1, n.heat * 1.5));
      n.marker.material.opacity = 0.45 + n.heat * 0.55;
      n.marker.scale.setScalar(1 + n.heat * 0.6);
      if (n.fan) {
        n.fan.material.color.copy(c);
        n.fan.material.opacity = 0.06 + n.heat * 0.22;
        n.fanEdge.material.color.copy(c);
      }
      if (n.pulse) {
        // seismic ring: slow idle pulse, fast accent pulse when hot
        n.ring = (n.ring + dt * (n.heat > 0.3 ? 0.9 : 0.25)) % 1;
        const r = 0.8 + n.ring * LURKER_RADIUS;
        const arr = n.pulse.geometry.attributes.position.array;
        const SEG = n.pulse.userData.seg;
        for (let i = 0; i <= SEG; i++) {
          const th = (i / SEG) * Math.PI * 2;
          const x = n.pos.x + Math.cos(th) * r, z = n.pos.z + Math.sin(th) * r;
          arr[i * 3] = x; arr[i * 3 + 1] = elevation(x, z) + 0.12; arr[i * 3 + 2] = z;
        }
        n.pulse.geometry.attributes.position.needsUpdate = true;
        n.pulse.material.color.copy(c);
        n.pulse.material.opacity = (1 - n.ring) * (0.25 + n.heat * 0.75);
      }
    });

    // Links cool down
    links.forEach((l) => {
      l.heat = Math.max(0, l.heat - dt * 0.8);
      l.line.material.color.copy(FG).lerp(ACCENT, l.heat);
      l.line.material.opacity = 0.28 + l.heat * 0.6;
    });

    // Packets
    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i];
      p.t += dt;
      if (p.t < 0) continue;
      const u = p.t / p.dur;
      if (u >= 1) { linkGroup.remove(p.m); p.m.material.dispose(); packets.splice(i, 1); continue; }
      p.m.visible = true;
      p.link.curve.getPoint(p.reverse ? 1 - u : u, p.m.position);
      p.m.material.opacity = p.alert ? 1 : Math.sin(u * Math.PI) * 0.8;
      if (p.alert) p.link.heat = Math.max(p.link.heat, 1);
    }

    controls.update();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  resize();
}
