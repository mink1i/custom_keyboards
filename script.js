import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const container = document.getElementById('preview-container');
container.innerHTML = ''; 

const scene = new THREE.Scene();

// Camera stays far enough from every keyboard format; model-specific scaling happens below.
const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 100);
camera.position.set(0, 2, 4); 

// Preserve the drawing buffer because a completed build can be saved as an image in the profile.
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(window.devicePixelRatio);
container.appendChild(renderer.domElement);

// OrbitControls provides inspection of the model without allowing the user to lose the scene by panning.
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false; 
controls.minDistance = 1;
controls.maxDistance = 10;

// A neutral two-light setup shows material colors without introducing a visible lighting tint.
scene.add(new THREE.AmbientLight(0xffffff, 0.7));
const dirLight = new THREE.DirectionalLight(0xffffff, 1);
dirLight.position.set(5, 10, 5);
scene.add(dirLight);

window.keyboardModel = null;
const loader = new GLTFLoader();

// Keep a stable parent group so every model is centered and scaled by the same coordinate system.
const wrapper = new THREE.Group();
scene.add(wrapper);

// This is exposed on window because size controls are declared in the single-page HTML template.
window.loadModel = function(filename) {
    // Remove only the previous model; lights, camera and controls remain alive between size changes.
    if (window.keyboardModel) {
        wrapper.remove(window.keyboardModel);
    }

    // Reset scale before measuring the next model so a previous compact layout cannot affect it.
    wrapper.scale.set(1, 1, 1);

    // Load the selected layout asynchronously to keep the UI responsive.
    loader.load(`models/${filename}`, (gltf) => {
        window.keyboardModel = gltf.scene;
        
        // Measure before adding to the wrapper: wrapper scale must not distort the source dimensions.
        const box = new THREE.Box3().setFromObject(window.keyboardModel);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());

        // The wrapper owns the normalized scene placement for all keyboard variants.
        wrapper.add(window.keyboardModel);
        
        // Move the model origin to its geometric center so rotation feels natural.
        window.keyboardModel.position.x = -center.x;
        window.keyboardModel.position.y = -center.y;
        window.keyboardModel.position.z = -center.z;

        // Fit every layout into the same visual stage instead of maintaining a separate camera preset.
        const maxDim = Math.max(size.x, size.y, size.z);
        if (maxDim > 0) {
            const scale = 5 / maxDim;
            wrapper.scale.set(scale, scale, scale);
        }

        // Return to a predictable inspection angle after a layout switch.
        camera.position.set(0, 2, 4);
        controls.target.set(0, 0, 0);
        controls.update();

        // Reapply selections only after all meshes exist in the new GLTF scene.
        if (typeof window.applyCurrentColors === 'function') {
            window.applyCurrentColors();
        }

        console.log(`Модель ${filename} идеально загрузилась!`);
    }, undefined, (error) => {
        console.error('Ошибка загрузки модели:', error);
    });
};

// Render a usable default model immediately when the configurator opens.
window.loadModel('key100.gltf');

// The loop also updates damping, therefore it runs even while the model is idle.
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}
animate();

// Raycasting translates a pointer position into the mesh that should receive a custom material.
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

window.addEventListener('pointerdown', (event) => {
    // Ignore clicks outside the visual stage so ordinary page controls do not trigger painting.
    const container = document.getElementById('preview-container');
    if (!container) return;

    // Pointer coordinates must be relative to the canvas rather than to the browser window.
    const rect = container.getBoundingClientRect();
    
    // The bounds check prevents an invalid normalized coordinate on page-level clicks.
    if (event.clientX >= rect.left && event.clientX <= rect.right &&
        event.clientY >= rect.top && event.clientY <= rect.bottom) {
        
        // Three.js raycasting expects normalized device coordinates in the -1..1 range.
        mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        // Cast from the active camera to find the visible mesh under the pointer.
        raycaster.setFromCamera(mouse, camera);

        if (window.keyboardModel) {
            // Search recursively because individual keys are nested inside the imported model.
            const intersects = raycaster.intersectObject(window.keyboardModel, true);
            
            if (intersects.length > 0) {
                // The first intersection is the visible surface nearest to the camera.
                const clickedMesh = intersects[0].object;
                
                // Keep painting UI decoupled from Three.js by publishing a semantic browser event.
                window.dispatchEvent(new CustomEvent('meshClicked', { detail: clickedMesh }));
            }
        }
    }
});

// Double-click uses the same hit-test path, but the UI interprets the event as an erase action.
window.addEventListener('dblclick', (event) => {
    const container = document.getElementById('preview-container');
    if (!container) return;

    const rect = container.getBoundingClientRect();
    if (event.clientX >= rect.left && event.clientX <= rect.right &&
        event.clientY >= rect.top && event.clientY <= rect.bottom) {
        
        mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);

        if (window.keyboardModel) {
            const intersects = raycaster.intersectObject(window.keyboardModel, true);
            if (intersects.length > 0) {
                const clickedMesh = intersects[0].object;
                // The explicit event keeps the erase gesture independent from paint selection logic.
                window.dispatchEvent(new CustomEvent('meshDoubleClicked', { detail: clickedMesh }));
            }
        }
    }
});

// Recalculate the projection and canvas together so a responsive layout never stretches the model.
window.addEventListener('resize', () => {
    if (!container.clientWidth) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
});
