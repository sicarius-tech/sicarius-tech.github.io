// Interactive product viewer: drag to rotate a GLB model.
// Usage: <div class="viewer" data-model="assets/models/x.glb" data-up="z"> ... </div>
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const isTouch = matchMedia('(pointer: coarse)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Material palette keyed by the source CAD material names.
function makeMaterials() {
  return {
    body:   new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.62, metalness: 0.15 }),
    steel:  new THREE.MeshStandardMaterial({ color: 0x8b9096, roughness: 0.38, metalness: 0.85 }),
    brass:  new THREE.MeshStandardMaterial({ color: 0xa08a52, roughness: 0.35, metalness: 0.9 }),
    black:  new THREE.MeshStandardMaterial({ color: 0x111213, roughness: 0.5, metalness: 0.1 }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.12, metalness: 1.0 }),
    lens:   new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.2, metalness: 0.0, transparent: true, opacity: 0.9 }),
  };
}

function pickMaterial(mats, srcName = '', meshName = '', variant) {
  const n = (srcName + ' ' + meshName).toLowerCase();
  if (variant === 'lurker') return mats.body;          // single-material CAD export
  if (n.includes('messing')) return mats.brass;
  if (n.includes('bolt') || n.includes('stahl')) return mats.steel;
  if (n.includes('spiegel')) return mats.mirror;
  if (n.includes('antenne')) return mats.black;
  if (n.includes('pir_')) return mats.lens;
  return mats.body;
}

export class ProductViewer {
  constructor(el) {
    this.el = el;
    this.canvas = el.querySelector('canvas');
    this.variant = el.dataset.variant;
    this.wire = false;
    this.visible = false;

    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(3, 5, 4);
    const rim = new THREE.DirectionalLight(new THREE.Color(css('--accent') || '#ff6a1f'), 0.7);
    rim.position.set(-4, -0.5, -4);
    this.scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.15));

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
    const c = (this.controls = new OrbitControls(this.camera, this.canvas));
    c.enableDamping = true;
    c.dampingFactor = 0.08;
    c.enablePan = false;
    c.enableZoom = false; // keep the mouse wheel for page scrolling
    c.autoRotate = !reduceMotion;
    c.autoRotateSpeed = 1.2;
    c.minPolarAngle = 0.15;
    c.maxPolarAngle = Math.PI - 0.15;
    c.addEventListener('start', () => { c.autoRotate = false; el.classList.add('is-interacting'); });

    // On touch screens, dragging the canvas would trap page scroll:
    // require a tap to activate rotation, tap outside to release.
    if (isTouch) {
      c.enabled = false;
      this.canvas.style.touchAction = 'pan-y';
      el.addEventListener('click', () => this.setTouchActive(true));
      document.addEventListener('touchstart', (e) => { if (!el.contains(e.target)) this.setTouchActive(false); }, { passive: true });
    }

    el.querySelector('[data-action="reset"]')?.addEventListener('click', (e) => { e.stopPropagation(); this.resetView(); });
    el.querySelector('[data-action="wire"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.wire = !this.wire;
      e.currentTarget.setAttribute('aria-pressed', this.wire);
      this.applyWire();
    });

    new ResizeObserver(() => this.resize()).observe(el);
    new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (this.visible) this.loop();
    }, { rootMargin: '100px' }).observe(el);

    this.load(el.dataset.model, el.dataset.up);
  }

  setTouchActive(on) {
    this.controls.enabled = on;
    this.canvas.style.touchAction = on ? 'none' : 'pan-y';
    this.el.classList.toggle('is-active', on);
  }

  async load(url, up) {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
    const root = gltf.scene;
    const mats = makeMaterials();
    const edgeMat = new THREE.LineBasicMaterial({ color: new THREE.Color(css('--accent') || '#ff6a1f'), transparent: true, opacity: 0.9 });

    root.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry = toCreasedNormals(o.geometry, Math.PI / 5);
      o.material = pickMaterial(mats, o.material?.name, o.name, this.variant);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 28), edgeMat);
      o.add(edges);
      edges.visible = false;
    });
    this.root = root;

    if (up === 'z') root.rotation.x = -Math.PI / 2;

    // Normalise: centre and scale to unit height.
    const pivot = new THREE.Group();
    pivot.add(root);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    root.position.sub(centre);
    const s = 1 / Math.max(size.x, size.y, size.z);
    pivot.scale.setScalar(s);
    this.scene.add(pivot);
    this.radius = size.clone().multiplyScalar(s).length() / 2;

    // Ground shadow catcher (subtle).
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: document.documentElement.classList.contains('light') ? 0.08 : 0.35 })
    );
    shadow.position.y = -(size.y * s) / 2 - 0.002;
    this.scene.add(shadow);

    this.resetView();
    this.el.classList.add('is-loaded');
    this.loop();
  }

  applyWire() {
    this.root?.traverse((o) => {
      if (o.isMesh) {
        const m = o.material;
        m.userData.baseOpacity ??= m.opacity;
        m.userData.baseTransparent ??= m.transparent;
        m.transparent = this.wire || m.userData.baseTransparent;
        m.opacity = this.wire ? 0.06 : m.userData.baseOpacity;
        m.depthWrite = !this.wire;
      }
      if (o.isLineSegments) o.visible = this.wire;
    });
  }

  fitDistance() {
    // Distance at which the model's bounding sphere fits both vertical and horizontal FOV.
    const vfov = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const hfov = Math.atan(Math.tan(vfov) * this.camera.aspect);
    return (this.radius || 0.8) / Math.sin(Math.min(vfov, hfov)) * 1.3;
  }

  resetView() {
    const dir = new THREE.Vector3(1, 0.55, 1.25).normalize();
    this.camera.position.copy(dir.multiplyScalar(this.fitDistance()));
    this.controls.target.set(0, 0, 0);
    this.controls.autoRotate = !reduceMotion;
    this.controls.update();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.el;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.radius) this.camera.position.setLength(this.fitDistance());
  }

  loop() {
    if (this.raf || !this.visible) return;
    const tick = () => {
      this.raf = null;
      if (!this.visible) return;
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
}

// Instantiated lazily by assets/js/site.js when a viewer nears the viewport.
