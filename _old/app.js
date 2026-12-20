import * as THREE from 'three';

import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { OrbitControls } from 'https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js';

// For post-processing, use the same version:
import { EffectComposer } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RenderPass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/OutputPass.js';

// Scene setup with fog for distance-based darkness
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1f1f1f);
scene.fog = new THREE.FogExp2(0x1f1f1f, 0.09); // color, density
//scene.fog = new THREE.Fog(0x1f1f1f, 5, 15); // Changed near/far distances

// Camera with independent position and view direction
const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 1000); // angle width, aspect ratio, near plane, far plane
camera.position.set(4, 2, 8); // Set your desired starting position



// Create renderer with post-processing support
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // Soft shadows for realism
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('canvas-container').appendChild(renderer.domElement);

// Setup post-processing composer - this is the key part
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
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
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5; // Slow auto-rotation



// Floor geometry
const floorGeometry = new THREE.PlaneGeometry(20, 20);
const floorMaterial = new THREE.MeshStandardMaterial({ 
    color: 0x174938, 
    roughness: 0.8,
    metalness: 0.2,
    side: THREE.DoubleSide
});
const floor = new THREE.Mesh(floorGeometry, floorMaterial);
floor.rotation.x = Math.PI / 2;
floor.position.set(0, -1, 0);
floor.receiveShadow = true;
scene.add(floor);

// Floating cube
const roundedCubeGeometry = new THREE.BoxGeometry(1, 1, 1, 32, 32, 32);

const cubeMaterial = new THREE.MeshStandardMaterial({ 
    color: 0x174938, 
    roughness: 0.2,
    metalness: .2
});

// Create cube mesh
const cube = new THREE.Mesh(roundedCubeGeometry, cubeMaterial);
cube.position.set(0, 2, 0); // position (x, y, z)

// Better rotation using degrees (convert to radians)
cube.rotation.x = THREE.MathUtils.degToRad(15);  // 15 degrees
cube.rotation.y = THREE.MathUtils.degToRad(30);  // 30 degrees
cube.rotation.z = 0;

cube.castShadow = true;
cube.receiveShadow = true;
//scene.add(cube);


const newRoundedCube = new RoundedBoxGeometry(1.5, 1.5, 1.5, 5, 0.1); // width, height, depth, segments, radius

const cube2 = new THREE.Mesh(newRoundedCube, cubeMaterial);   
cube2.position.set(0, 2, 0);

// Better rotation using degrees (convert to radians)
cube2.rotation.x = THREE.MathUtils.degToRad(15);  // 15 degrees
cube2.rotation.y = THREE.MathUtils.degToRad(30);  // 30 degrees
cube2.rotation.z = 0;

cube2.castShadow = true;
cube2.receiveShadow = true;

scene.add(cube2);


// Lighting with enhanced depth effect
const ambientLight = new THREE.AmbientLight(0x404040, 0.15); 
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 3);
directionalLight.position.set(0, 10, 5);
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.set(2048, 2048);
directionalLight.shadow.bias = -0.0005;
directionalLight.shadow.radius = 10;
directionalLight.shadow.camera.near = 0.1; 
directionalLight.shadow.camera.far = 30;
directionalLight.shadow.camera.left = -10;
directionalLight.shadow.camera.right = 10;
directionalLight.shadow.camera.top = 10;
directionalLight.shadow.camera.bottom = -10;
scene.add(directionalLight);


const rimLight = new THREE.DirectionalLight(0x4affbf, 2.5);   // cool edge light
rimLight.position.set(-6, 4, -6);
scene.add(rimLight);

// Handle window resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight); // Update composer size
});


// Animation loop
function animate() {
    requestAnimationFrame(animate);
    filmPass.uniforms.uTime.value = performance.now() * 0.001; // grain animation
    const t = performance.now() * 0.001;
        cube.position.y = 2 + Math.sin(t * 0.8) * 0.1;
        cube.rotation.y += 0.002; // cube movement
    controls.update(); // Important: update controls every frame
    composer.render(); // Use composer instead of direct render
}

animate();

