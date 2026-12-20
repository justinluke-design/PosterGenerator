import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/* ==========================================================
   1. SCENE, CAMERA, RENDERER
   ========================================================== */
const container = document.getElementById('canvas-container');
const overlay = document.getElementById('poster-overlay');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f0f10);
// Distance fog: things further away than FOG_NEAR start fading into the background colour,
// and are completely gone at FOG_FAR. Lower both numbers for a hazier scene.
const FOG_NEAR = 16, FOG_FAR = 32;
scene.fog = new THREE.Fog(0x0f0f10, FOG_NEAR, FOG_FAR);

const camera = new THREE.PerspectiveCamera(38, container.clientWidth / container.clientHeight, 0.1, 1000);
camera.position.set(0, 2.2, 16);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

// Post-processing: render the scene, add a little glow, then grain and vignette
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(
  new THREE.Vector2(container.clientWidth, container.clientHeight),
  0.01,   // strength
  0.01,   // radius
  0.05    // threshold
));
composer.addPass(new OutputPass());

const filmPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.05 } },
  vertexShader: `varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uGrain; varying vec2 vUv;
    float rand(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float v = smoothstep(0.8, 0.2, distance(vUv, vec2(0.5)));
      c.rgb *= mix(0.35, 1.0, v);                              // vignette
      c.rgb += (rand(vUv + fract(uTime)) - 0.5) * uGrain;      // grain
      gl_FragColor = c;
    }`
});
composer.addPass(filmPass);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.target.set(0, 1.5, 0);
controls.maxPolarAngle = Math.PI / 2 - 0.05;   // can't go under the floor
controls.minDistance = 3;
controls.maxDistance = 40;

/* ==========================================================
   2. FLOOR
   ========================================================== */
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x174938, roughness: 0.9, metalness: 0, side: THREE.DoubleSide })
);
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, -1, 0);
floor.receiveShadow = true;
scene.add(floor);

/* ==========================================================
   3. THE SHAPES
   ========================================================== */
const shapeMaterial = new THREE.MeshStandardMaterial({ color: 0x197252, roughness: 0.65, metalness: 0 });

// [type, size]. Add or remove lines to change the shapes.
const specs = [
  ['box', 1.7],
  ['torus', 1.4],
  ['capsule', 1.5],
];

function createShape(type, size) {
  switch (type) {
    case 'box':
      return { geometry: new RoundedBoxGeometry(size, size, size, 6, size * 0.12), radius: size * 0.75 };
    case 'torus':
      return { geometry: new THREE.TorusGeometry(0.75, 0.5, 32, 32), radius: size * 0.5 };
    case 'capsule':
      return { geometry: new THREE.CapsuleGeometry(size * 0.2, size * 0.5, 8, 24), radius: size * 0.45 };
    default:
      return { geometry: new THREE.SphereGeometry(size / 2, 48, 32), radius: size / 2 };
  }
}

const floaters = specs.map(([type, size]) => {
  const { geometry, radius } = createShape(type, size);
  const mesh = new THREE.Mesh(geometry, shapeMaterial);
  mesh.castShadow = true;
  mesh.userData = { radius };
  scene.add(mesh);
  return mesh;
});

// A seeded random number generator: the same seed always gives the same numbers.
// This is why a saved poster only needs to store ONE number to recreate its layout.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let seed = 1;
function applySeed(newSeed) {
  seed = newSeed;
  const rand = mulberry32(seed);
  floaters.forEach((mesh) => {
    const dir = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
    const origin = dir.multiplyScalar(0.6 + rand() * 1.9);
    origin.y += 2;
    mesh.rotation.set(rand() * 6.28, rand() * 6.28, rand() * 6.28);
    Object.assign(mesh.userData, {
      origin,
      amp:   new THREE.Vector3(0.25 + rand() * 0.35, 0.2 + rand() * 0.3, 0.25 + rand() * 0.35),
      speed: new THREE.Vector3(0.12 + rand() * 0.15, 0.15 + rand() * 0.15, 0.12 + rand() * 0.15),
      phase: new THREE.Vector3(rand() * 6.28, rand() * 6.28, rand() * 6.28),
      spin:  new THREE.Vector3(0.04 + rand() * 0.08, 0.04 + rand() * 0.08, 0.02 + rand() * 0.04)
    });
  });
}
applySeed(Math.floor(Math.random() * 1e9));

/* ==========================================================
   3b. SMOKE (soft drifting haze puffs)
   ========================================================== */
const SMOKE = {
  amount: 0.12,                  // overall strength: 0 = off, 0.12 = subtle, 0.3 = thick
  count: 16,                     // how many puffs
  size: 7,                       // size of each puff (world units; the shapes are about 1.5)
  speed: 0.25,                   // how fast they drift: 0 = frozen
  spread: { x: 10, y: 3.5, z: 7 },   // how far from the middle the puffs can roam
  color: 0x8fc4a8                // tint
};

// One soft cloud picture, painted once: lots of fuzzy blobs, faded out toward the edges
const smokeTexture = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const rand = mulberry32(42);
  for (let i = 0; i < 30; i++) {
    const x = 128 + (rand() - 0.5) * 130, y = 128 + (rand() - 0.5) * 130, r = 25 + rand() * 55;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${0.12 + rand() * 0.2})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
  }
  g.globalCompositeOperation = 'destination-in';   // soft circular edge so no square shows
  const edge = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  edge.addColorStop(0, 'rgba(255,255,255,1)');
  edge.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = edge;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
})();

const puffs = [];
(function makeSmoke() {
  const rand = mulberry32(7);   // fixed seed: the smoke is laid out the same on every load
  for (let i = 0; i < SMOKE.count; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: smokeTexture, color: SMOKE.color, transparent: true, opacity: 0, depthWrite: false, fog: false
    }));
    sprite.scale.setScalar(SMOKE.size * (0.6 + rand() * 0.8));
    const home = new THREE.Vector3(
      (rand() - 0.5) * 2 * SMOKE.spread.x,
      2 + (rand() - 0.5) * 2 * SMOKE.spread.y,
      (rand() - 0.5) * 2 * SMOKE.spread.z
    );
    sprite.userData = {
      home, strength: 0.5 + rand() * 0.5,
      phase: rand() * 6.28, rot: (rand() - 0.5) * 0.1,
      drift: new THREE.Vector3(0.5 + rand(), 0.3 + rand() * 0.5, 0.5 + rand())
    };
    scene.add(sprite);
    puffs.push(sprite);
  }
})();

function updateSmoke(t) {
  const s = t * SMOKE.speed;
  puffs.forEach((p) => {
    const d = p.userData;
    p.position.set(
      d.home.x + Math.sin(s * d.drift.x + d.phase) * 1.5,
      d.home.y + Math.sin(s * d.drift.y + d.phase * 2) * 0.6,
      d.home.z + Math.sin(s * d.drift.z + d.phase * 3) * 1.5
    );
    p.material.rotation = d.phase + s * d.rot;
    p.material.opacity = SMOKE.amount * d.strength * (0.7 + 0.3 * Math.sin(s * 1.3 + d.phase));
  });
}

/* ==========================================================
   4. LIGHTS
   ========================================================== */
scene.add(new THREE.AmbientLight(0x404040, 0.35));

const keyLight = new THREE.DirectionalLight(0xffffff, 2);
keyLight.position.set(0, 10, 5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.radius = 6;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.camera.near = 0.1;
keyLight.shadow.camera.far = 30;
keyLight.shadow.camera.left = -6;
keyLight.shadow.camera.right = 6;
keyLight.shadow.camera.top = 6;
keyLight.shadow.camera.bottom = -6;
scene.add(keyLight);

const bounce = new THREE.PointLight(0xff5c8a, 6);
bounce.position.set(0, -0.5, 3);
scene.add(bounce);

const rimLight = new THREE.DirectionalLight(0xffffff, 2.5);
rimLight.position.set(-6, 4, -6);
scene.add(rimLight);

/* ==========================================================
   5. RESIZE + ANIMATION
   ========================================================== */
function resize() {
  const w = container.clientWidth, h = container.clientHeight;
  if (!w || !h) return;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  redrawOverlay();
}
new ResizeObserver(resize).observe(container);

const clock = new THREE.Clock();
const offset = new THREE.Vector3();
let timeOffset = 0;   // lets a loaded poster jump back to the moment it was saved

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  const t = clock.elapsedTime + timeOffset;

  floaters.forEach((shape) => {
    const d = shape.userData;
    shape.position.set(
      d.origin.x + Math.sin(t * d.speed.x + d.phase.x) * d.amp.x,
      d.origin.y + Math.sin(t * d.speed.y + d.phase.y) * d.amp.y,
      d.origin.z + Math.sin(t * d.speed.z + d.phase.z) * d.amp.z
    );
    shape.rotation.x += d.spin.x * dt;
    shape.rotation.y += d.spin.y * dt;
    shape.rotation.z += d.spin.z * dt;
  });

  updateSmoke(t);

  // push shapes apart if they get too close
  for (let a = 0; a < floaters.length; a++) {
    for (let b = a + 1; b < floaters.length; b++) {
      offset.subVectors(floaters[b].position, floaters[a].position);
      const dist = offset.length();
      const minDist = floaters[a].userData.radius + floaters[b].userData.radius + 0.05;
      if (dist < minDist && dist > 0.0001) {
        offset.multiplyScalar((minDist - dist) / dist / 2);
        floaters[b].position.add(offset);
        floaters[a].position.sub(offset);
      }
    }
  }

  filmPass.uniforms.uTime.value = clock.elapsedTime;
  controls.update();
  composer.render();
  drawBlurBackground();
}
// Full-window scene background: a second renderer draws the same 3D scene straight onto
// the #bg-blur canvas at the exact window size (times the screen's pixel ratio), so it is
// never stretched or pixelated, even on a 4K screen. The .glass layer in style.css blurs it.
// It is lined up with the poster frame: inside the frame, both draw the exact same view, and the
// background simply carries on past the frame's edges (see setViewOffset below).
// Drawn every 2nd frame to stay light. No shadows or bloom here (you can't see them through the blur).
const bgCanvas = document.getElementById('bg-blur');
const bgRenderer = new THREE.WebGLRenderer({ canvas: bgCanvas, antialias: true });
bgRenderer.toneMapping = THREE.ACESFilmicToneMapping;
bgRenderer.toneMappingExposure = 1.1;
bgRenderer.outputColorSpace = THREE.SRGBColorSpace;
const bgCamera = new THREE.PerspectiveCamera(camera.fov, window.innerWidth / window.innerHeight, camera.near, camera.far);

function sizeBackground() {
  bgRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));   // lower the 2 if a 4K screen feels slow
  bgRenderer.setSize(window.innerWidth, window.innerHeight, false);   // false = CSS keeps the canvas full-window
  bgCamera.aspect = window.innerWidth / window.innerHeight;
  bgCamera.updateProjectionMatrix();
}
sizeBackground();
window.addEventListener('resize', sizeBackground);

let bgFrame = 0;
function drawBlurBackground() {
  if (++bgFrame % 2) return;
  // Line up with the poster: treat the poster frame as the "full picture" (same shape and field of
  // view as the poster camera) and render the part of it that falls inside the window.
  const r = container.getBoundingClientRect();
  const pw = container.clientWidth, ph = container.clientHeight;
  if (pw && ph) {
    bgCamera.aspect = pw / ph;
    bgCamera.setViewOffset(pw, ph, -(r.left + container.clientLeft), -(r.top + container.clientTop),
                           window.innerWidth, window.innerHeight);
  }
  bgCamera.position.copy(camera.position);     // follows the orbit controls
  bgCamera.quaternion.copy(camera.quaternion);
  bgRenderer.render(scene, bgCamera);
  if (!document.body.classList.contains('bg-ready')) {   // first frame drawn: start the show
    document.body.classList.add('bg-ready');
    // the poster text fades in shortly after the poster itself appears (which waits for the glass)
    const css = getComputedStyle(document.documentElement);
    const glassTime = parseFloat(css.getPropertyValue('--reveal-delay')) + parseFloat(css.getPropertyValue('--reveal-time'));
    replayReveal(glassTime + 0.8);
  }
}

animate();

/* ==========================================================
   6. POSTER TEXT (one function draws the preview AND the export)
   ========================================================== */
const fields = {
  title: document.getElementById('f-title'),
  date:  document.getElementById('f-date'),
  time:  document.getElementById('f-time'),
  cost:  document.getElementById('f-cost'),
  extra: document.getElementById('f-extra'),
};
const TEXT_COLOR = '#8fa89a';
const TITLE_FONT = '"Michroma", sans-serif';
const BODY_FONT  = '"IBM Plex Mono", monospace';

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  text.split('\n').forEach((paragraph) => {
    let line = '';
    paragraph.split(' ').forEach((word) => {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
      else line = test;
    });
    lines.push(line);
  });
  return lines;
}

// Subtle film grain, drawn on top of everything (preview, thumbnail AND export).
const GRAIN_AMOUNT = 0.05;   // strength: 0 = none, 0.05 = very subtle, 0.12 = subtle, 0.3 = heavy
const GRAIN_SIZE = 0.5;      // speck size: 0.5 = fine, 1 = normal, 2 = chunky
let grainTile = null;
function drawGrain(ctx, W, H) {
  if (!grainTile) {
    grainTile = document.createElement('canvas');
    grainTile.width = grainTile.height = 256;
    const g = grainTile.getContext('2d');
    const img = g.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() < 0.5 ? 0 : 255;          // black or white speck
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = Math.random() * GRAIN_AMOUNT * 255;
    }
    g.putImageData(img, 0, 0);
  }
  const k = Math.max(W / 1080, 1) * GRAIN_SIZE;   // keeps the grain size consistent
  ctx.save();
  ctx.scale(k, k);
  ctx.fillStyle = ctx.createPattern(grainTile, 'repeat');
  ctx.fillRect(0, 0, W / k, H / k);
  ctx.restore();
}

function drawPosterText(ctx, W, H) {
  const pad = W * 0.07;
  const maxW = W - pad * 2;
  ctx.fillStyle = TEXT_COLOR;
  ctx.textBaseline = 'top';

  // title at the top
  const titleSize = W * 0.085;
  ctx.font = `400 ${titleSize}px ${TITLE_FONT}`;
  wrapText(ctx, fields.title.value.toUpperCase(), maxW).forEach((line, i) => {
    ctx.fillText(line, pad, pad + i * titleSize * 1.2);
  });

  // details at the bottom
  const bodySize = W * 0.045;
  const extraSize = W * 0.032;
  const mainLines = [fields.date.value, fields.time.value, fields.cost.value].filter(Boolean);

  ctx.font = `300 ${extraSize}px ${BODY_FONT}`;
  const extraLines = fields.extra.value ? wrapText(ctx, fields.extra.value, maxW) : [];

  const gap = mainLines.length && extraLines.length ? bodySize * 0.6 : 0;
  const total = mainLines.length * bodySize * 1.4 + gap + extraLines.length * extraSize * 1.4;
  let y = H - pad - total;

  ctx.font = `400 ${bodySize}px ${BODY_FONT}`;
  mainLines.forEach((line) => { ctx.fillText(line, pad, y); y += bodySize * 1.4; });

  y += gap;
  ctx.font = `300 ${extraSize}px ${BODY_FONT}`;
  extraLines.forEach((line) => { ctx.fillText(line, pad, y); y += extraSize * 1.4; });

  drawGrain(ctx, W, H);   // grain goes on last, over everything
}

function redrawOverlay() {
  const r = container.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio, 2);
  overlay.width = r.width * dpr;      // changing the size also clears the canvas
  overlay.height = r.height * dpr;
  drawPosterText(overlay.getContext('2d'), overlay.width, overlay.height);
}


// Restart the scan-line swipe: take the class off, force a reflow, put it back
// delay = seconds to wait before the text fades in (so it lands after the glass sweep)
function replayReveal(delay = 0) {
  container.style.setProperty('--text-delay', delay + 's');
  container.classList.remove('is-revealing');
  void container.offsetWidth;
  container.classList.add('is-revealing');
}

Object.values(fields).forEach((el) => el.addEventListener('input', redrawOverlay));

// Canvas can't use a font until it has downloaded, so ask for them explicitly
Promise.all([
  document.fonts.load(`400 40px ${TITLE_FONT}`),
  document.fonts.load(`300 20px ${BODY_FONT}`)
]).then(redrawOverlay).catch(() => {});

/* ==========================================================
   7. SAVING AND LOADING (talks to your server, which talks to MongoDB)
   ========================================================== */
const API = '/api/posters';
const colorInput = document.getElementById('f-color');
const gallery = document.getElementById('gallery');
const galleryEmpty = document.getElementById('gallery-empty');
const saveButton = document.getElementById('btn-save');
const deleteButton = document.getElementById('btn-delete');
const statusEl = document.getElementById('status');

// Each browser gets a random ID, so people only see their own posters.
let ownerId = null;
try { ownerId = localStorage.getItem('poster-owner'); } catch (e) {}
if (!ownerId) {
  // crypto.randomUUID only exists on secure pages (https or localhost), so fall back if missing
  ownerId = (window.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  try { localStorage.setItem('poster-owner', ownerId); } catch (e) {}
}

let currentId = null;   // the id of the poster being edited (null = a brand new one)

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle('is-error', isError);
}

colorInput.addEventListener('input', () => shapeMaterial.color.set(colorInput.value));
document.getElementById('btn-shuffle').addEventListener('click', () => applySeed(Math.floor(Math.random() * 1e9)));

// A small picture of the poster, saved with it so the gallery has something to show
function makeThumbnail() {
  composer.render();
  const c = document.createElement('canvas');
  c.width = 270;
  c.height = 480;
  const ctx = c.getContext('2d');
  ctx.drawImage(renderer.domElement, 0, 0, 270, 480);
  drawPosterText(ctx, 270, 480);
  return c.toDataURL('image/jpeg', 0.7);
}

// Gather everything on screen into one object to send to the server
function collect() {
  return {
    ownerId,
    title: fields.title.value,
    date: fields.date.value,
    time: fields.time.value,
    cost: fields.cost.value,
    extra: fields.extra.value,
    scene: { seed, color: colorInput.value, pose: clock.elapsedTime + timeOffset },
    thumbnail: makeThumbnail()
  };
}

// Put a saved poster back onto the screen
function fill(p) {
  currentId = p._id;
  Object.keys(fields).forEach((k) => { fields[k].value = p[k] || ''; });
  colorInput.value = p.scene.color;
  shapeMaterial.color.set(p.scene.color);
  applySeed(p.scene.seed);
  timeOffset = p.scene.pose - clock.elapsedTime;
  deleteButton.hidden = false;
  redrawOverlay();
    replayReveal();
}

function startNew() {
  currentId = null;
  Object.values(fields).forEach((el) => { el.value = ''; });
  timeOffset = 0;
  applySeed(Math.floor(Math.random() * 1e9));
  deleteButton.hidden = true;
  redrawOverlay();
}

// A small helper for talking to the server
async function api(url, options = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || res.statusText);
  }
  return res.status === 204 ? null : res.json();
}

let firstGalleryLoad = true;   // only the very first gallery load animates in
async function refreshGallery() {
  const posters = await api(`${API}?owner=${encodeURIComponent(ownerId)}`);
  gallery.innerHTML = '';
  galleryEmpty.hidden = posters.length > 0;
   posters.forEach((p, i) => {
    const li = document.createElement('li');
    li.style.setProperty('--i', i);
    if (firstGalleryLoad) li.classList.add('intro');
    if (p._id === currentId) li.classList.add('is-active');
    const img = document.createElement('img');
    img.src = p.thumbnail;
    img.alt = p.title;
    const label = document.createElement('span');
    label.textContent = p.title;      // textContent (not innerHTML), so typed text can't inject code
    li.append(img, label);
    li.addEventListener('click', () => { fill(p); refreshGallery(); setStatus(`Opened "${p.title}"`); });
    gallery.append(li);
  });
  firstGalleryLoad = false;
}

saveButton.addEventListener('click', async () => {
  if (!fields.title.value.trim()) return setStatus('Add a title first.', true);
  try {
    const body = JSON.stringify(collect());
    const saved = currentId
      ? await api(`${API}/${currentId}`, { method: 'PUT', body })    // UPDATE
      : await api(API, { method: 'POST', body });                     // CREATE
    currentId = saved._id;
    deleteButton.hidden = false;
    setStatus('Saved.');
    refreshGallery();
  } catch (e) {
    setStatus(`Could not save: ${e.message}`, true);
  }
});

deleteButton.addEventListener('click', async () => {
  if (!currentId || !confirm('Delete this poster? This cannot be undone.')) return;
  try {
    await api(`${API}/${currentId}?owner=${encodeURIComponent(ownerId)}`, { method: 'DELETE' });
    startNew();
    refreshGallery();
    setStatus('Deleted.');
  } catch (e) {
    setStatus(`Could not delete: ${e.message}`, true);
  }
});

document.getElementById('btn-new').addEventListener('click', () => {
  startNew();
  refreshGallery();
  setStatus('');
});

refreshGallery().catch(() => {
  setStatus("Can't reach the server. Open this page at http://localhost:3000", true);
});

/* ==========================================================
   8. EXPORT (1080 x 1920 PNG)
   ========================================================== */
let exportRig = null;
document.getElementById('btn-export').addEventListener('click', async () => {
  await document.fonts.ready;
  const W = 1080, H = 1920;

  // Separate hidden renderer: the small preview on screen is never resized or disturbed.
  if (!exportRig) {
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.setSize(W, H, false);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.1;
    r.outputColorSpace = THREE.SRGBColorSpace;
    const cam = new THREE.PerspectiveCamera(camera.fov, W / H, camera.near, camera.far);
    const c = new EffectComposer(r);
    c.setPixelRatio(1);
    c.setSize(W, H);
    c.addPass(new RenderPass(scene, cam));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.1, 0.9, 0.8));
    c.addPass(new OutputPass());
    c.addPass(filmPass);
    exportRig = { r, cam, c };
  }
  // Same view as the preview (both are 9:16), just at full resolution
  exportRig.cam.position.copy(camera.position);
  exportRig.cam.quaternion.copy(camera.quaternion);
  exportRig.c.render();

  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');
  ctx.drawImage(exportRig.r.domElement, 0, 0, W, H);  // the scene first...
  drawPosterText(ctx, W, H);                          // ...then the text on top

  out.toBlob((blob) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = (fields.title.value || 'poster').replace(/\s+/g, '-') + '.png';
    link.click();
    URL.revokeObjectURL(link.href);
  });
});
