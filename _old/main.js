import * as THREE from 'https://esm.sh/three@0.160.0';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// Scene setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a2e);

// Camera with perspective and hero angle (slightly looking up)
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(3, 4, 5); // Hero angle - elevated view

// Renderer with shadow support
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

document.getElementById('canvas-container').appendChild(renderer.domElement);

// Create floor plane
const floorGeometry = new THREE.PlaneGeometry(20, 20);
const floorMaterial = new THREE.MeshStandardMaterial({
    color: 0x888D9D,
    roughness: 0.5,
    metalness: 0.2
});
const floor = new THREE.Mesh(floorGeometry, floorMaterial);
floor.rotation.x = Math.PI / 2; // Rotate to lie flat
floor.receiveShadow = true;
scene.add(floor);

// Create cube that floats above the floor
const cubeGeometry = new THREE.BoxGeometry(1.5, 1.5, 1.5);
const cubeMaterial = new THREE.MeshStandardMaterial({ 
    color: 0x6a4c93,
    roughness: 0.3,
    metalness: 0.5
});
const cube = new THREE.Mesh(cubeGeometry, cubeMaterial);
cube.position.y = 1; // Float above floor
cube.castShadow = true;
cube.receiveShadow = true;
scene.add(cube);

// Lighting setup - Light directly above casting shadows
const ambientLight = new THREE.AmbientLight(0x404040, 0.3);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
directionalLight.position.set(5, 10, 7); // Above and angled
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.width = 1024;
directionalLight.shadow.mapSize.height = 1024;
directionalLight.shadow.camera.near = 0.1;
directionalLight.shadow.camera.far = 50;
directionalLight.shadow.camera.left = -10;
directionalLight.shadow.camera.right = 10;
directionalLight.shadow.camera.top = 10;
directionalLight.shadow.camera.bottom = -10;
scene.add(directionalLight);

// Add point light from above for extra illumination
const pointLight = new THREE.PointLight(0x4a4dff, 0.8, 20);
pointLight.position.set(0, 5, 0);
scene.add(pointLight);

// Add orbit controls for mouse interaction
const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 2;
controls.maxDistance = 15;

// Handle window resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// Remove loading text
document.getElementById('loading').style.display = 'none';

// Animation loop
function animate() {
    requestAnimationFrame(animate);
    
    // Subtle cube rotation
    cube.rotation.x += 0.005;
    cube.rotation.y += 0.01;
    
    // Update controls
    controls.update();
    
    renderer.render(scene, camera);
}

animate();
