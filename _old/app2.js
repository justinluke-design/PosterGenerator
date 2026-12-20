import * as THREE from 'three';

import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { OrbitControls } from 'https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js';

// For post-processing, use the same version:
import { EffectComposer } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RenderPass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/OutputPass.js';

const container = document.getElementById('canvas-container');


// Scene setup with fog for distance-based darkness
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1f1f1f);
//scene.fog = new THREE.FogExp2(0x1f1f1f, 0.09); // color, density
scene.fog = new THREE.Fog(0x0f0f10, 9, 20); // Changed near/far distances

// Camera with independent position and view direction
const camera = new THREE.PerspectiveCamera(38, container.clientWidth / container.clientHeight, 0.1, 1000);
camera.position.set(0, 2.2, 16);   // further back, because the poster frame is tall and narrow



// Create renderer with post-processing support
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // Soft shadows for realism
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

// Setup post-processing composer - this is the key part
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(container.clientWidth, container.clientHeight),
    0.1,   // strength
    0.9,   // radius
    0.8   // threshold
);

composer.addPass(bloomPass);
composer.addPass(new OutputPass);

const filmPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.05 } },
  vertexShader: `varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uGrain; varying vec2 vUv;
    float rand(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float v = smoothstep(0.8, 0.2, distance(vUv, vec2(0.5)));
      c.rgb *= mix(0.35, 1.0, v);                                   // vignette
      c.rgb += (rand(vUv + fract(uTime)) - 0.5) * uGrain;           // grain
      gl_FragColor = c;
    }`
});

composer.addPass(filmPass);

// Create OrbitControls after renderer is initialized
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.enableRotate = true;
controls.enablePan = true;
controls.enableZoom = true;
controls.target.set(0, 1.5, 0);

controls.maxPolarAngle = Math.PI / 2 - 0.05;  // can't go under the floor
controls.minDistance = 1;
controls.maxDistance = 140;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.5; // Slow auto-rotation



// Floor geometry
const floorGeometry = new THREE.PlaneGeometry(60, 60);
const floorMaterial = new THREE.MeshStandardMaterial({ 
    color: 0x174938, 
    roughness: 0.9,
    metalness: 0,
    side: THREE.DoubleSide
});
const floor = new THREE.Mesh(floorGeometry, floorMaterial);
floor.rotation.x = Math.PI / 2;
floor.position.set(0, -1, 0);
floor.receiveShadow = true;
scene.add(floor);


// ---------- Floating cluster ----------
const matte = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0 });
const greenish = matte(0x197252);

// Each entry: [type, size, material]. "size" is roughly the shape's overall width.
const specs = [
  ['box',     1.7, greenish],   // your original box, now with rounded corners
  ['torus',   1.4, greenish],
  ['capsule', 1.5, greenish],
];
function createShape(type, size) {
  switch (type) {
    case 'sphere':
      return { geometry: new THREE.SphereGeometry(size / 2, 48, 32), radius: size / 2 };
    case 'box':
      return {
        geometry: new RoundedBoxGeometry(size, size, size, 6, size * 0.12),
        radius: size * 0.75
      };
    case 'torus':
      return {
        geometry: new THREE.TorusGeometry(.75, .5, 32, 32), //radius: 1, tube: 2, radialSegments: 10, tubularSegments: 10
        radius: size * 0.5
      };
    case 'capsule':
      return {
        geometry: new THREE.CapsuleGeometry(size * 0.2, size * 0.5, 8, 24),
        radius: size * 0.45
      };
  }
}

const floaters = specs.map(([type, size, material]) => {
  const { geometry, radius } = createShape(type, size);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = false;

  // start somewhere in a loose cluster above the floor
  const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
  const origin = dir.multiplyScalar(0.6 + Math.random() * 1.9);
  origin.y += 2;

  mesh.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
  mesh.userData = {
    radius,
    origin,
    amp:   new THREE.Vector3(0.25 + Math.random() * 0.35, 0.2 + Math.random() * 0.3, 0.25 + Math.random() * 0.35),
    speed: new THREE.Vector3(0.12 + Math.random() * 0.15, 0.15 + Math.random() * 0.15, 0.12 + Math.random() * 0.15),
    phase: new THREE.Vector3(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28),
    spin:  new THREE.Vector3(0.04 + Math.random() * 0.08, 0.04 + Math.random() * 0.08, 0.02 + Math.random() * 0.04)
  };
  scene.add(mesh);
  return mesh;
});


// Lighting with enhanced depth effect
const ambientLight = new THREE.AmbientLight(0x404040, 0.35); 
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 2);
directionalLight.position.set(0, 10, 5);
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.set(2048, 2048);
directionalLight.shadow.camera.far = 30;
directionalLight.shadow.radius = 6;
directionalLight.shadow.bias = -0.0005;
directionalLight.shadow.camera.near = 0.1; 
directionalLight.shadow.camera.far = 30;
directionalLight.shadow.camera.left = -6;
directionalLight.shadow.camera.right = 6;
directionalLight.shadow.camera.top = 6;
directionalLight.shadow.camera.bottom = -6;
scene.add(directionalLight);

const bounce = new THREE.PointLight(0xff5c8a, 6);
bounce.position.set(0, -0.5, 3);
scene.add(bounce);

const rimLight = new THREE.DirectionalLight(0xffffff, 2.5);   // cool edge light
rimLight.position.set(-6, 4, -6);
scene.add(rimLight);

// Handle window resize
function resize() {
  const w = container.clientWidth, h = container.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  redrawOverlay();   // defined in step 4
}
new ResizeObserver(resize).observe(container);

// Animation loop
const clock = new THREE.Clock();
const offset = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  const t = clock.elapsedTime;

  // slow drift and spin for each shape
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

  // gently push apart any shapes that get too close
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

  // film grain animates over time (only if you added the filmPass)
  filmPass.uniforms.uTime.value = t;

  controls.update();
  composer.render();
}

animate();






// ---------- Poster text (one function draws both the preview and the export) ----------
const fields = {
  title: document.getElementById('f-title'),
  date:  document.getElementById('f-date'),
  time:  document.getElementById('f-time'),
  cost:  document.getElementById('f-cost'),
  extra: document.getElementById('f-extra'),
};
const overlay = document.getElementById('poster-overlay');
const TEXT_COLOR = '#8fa89a';
const TITLE_FONT = '"Microgramma", sans-serif';
const BODY_FONT  = '"univers-next-pro", sans-serif';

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

function drawPosterText(ctx, W, H) {
  const pad = W * 0.07;
  const maxW = W - pad * 2;
  ctx.fillStyle = TEXT_COLOR;
  ctx.textBaseline = 'top';

  // title, top of the poster
  const titleSize = W * 0.12;
  ctx.font = `700 ${titleSize}px ${TITLE_FONT}`;
  wrapText(ctx, fields.title.value.toUpperCase(), maxW).forEach((line, i) => {
    ctx.fillText(line, pad, pad + i * titleSize * 1.05);
  });

  // details, bottom of the poster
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
}

function redrawOverlay() {
  const r = container.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio, 2);
  overlay.width = r.width * dpr;      // resetting the size also clears the canvas
  overlay.height = r.height * dpr;
  drawPosterText(overlay.getContext('2d'), overlay.width, overlay.height);
}

Object.values(fields).forEach((el) => el.addEventListener('input', redrawOverlay));
document.fonts.ready.then(redrawOverlay);

// ---------- Save (stores your text in this browser) ----------
const DRAFT_KEY = 'poster-draft';
const saveButton = document.getElementById('btn-save');

function loadDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}');
    Object.entries(draft).forEach(([key, value]) => { if (fields[key]) fields[key].value = value; });
  } catch (e) { /* storage unavailable, ignore */ }
  redrawOverlay();
}
saveButton.addEventListener('click', () => {
  try {
    const draft = {};
    Object.entries(fields).forEach(([key, el]) => { draft[key] = el.value; });
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    saveButton.textContent = 'Saved';
    setTimeout(() => { saveButton.textContent = 'Save'; }, 1200);
  } catch (e) { saveButton.textContent = 'Could not save'; }
});
loadDraft();

// ---------- Export (1080 x 1920 PNG) ----------
document.getElementById('btn-export').addEventListener('click', async () => {
  await document.fonts.ready;
  const W = 1080, H = 1920;

  renderer.setPixelRatio(1);
  composer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  composer.setSize(W, H);
  composer.render();                                  // draw the scene at poster size

  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');
  ctx.drawImage(renderer.domElement, 0, 0, W, H);     // scene first...
  drawPosterText(ctx, W, H);                          // ...then the text on top

  const dpr = Math.min(window.devicePixelRatio, 2);   // put the preview back to normal
  renderer.setPixelRatio(dpr);
  composer.setPixelRatio(dpr);
  resize();

  out.toBlob((blob) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = (fields.title.value || 'poster').replace(/\s+/g, '-') + '.png';
    link.click();
    URL.revokeObjectURL(link.href);
  });
});