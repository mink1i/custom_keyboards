import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const container = document.getElementById('preview-container');
container.innerHTML = ''; 

const scene = new THREE.Scene();

// Камера подходит для всех размеров клавиатуры, а точный масштаб задается ниже.
const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 100);
camera.position.set(0, 2, 4); 

// Сохраняем картинку из сцены, чтобы готовую сборку можно было сохранить в профиль.
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(window.devicePixelRatio);
container.appendChild(renderer.domElement);

// Пользователь может крутить и приближать модель, но не может случайно увести ее в сторону.
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false; 
controls.minDistance = 1;
controls.maxDistance = 10;

// Нейтральный свет показывает цвета материалов без лишнего оттенка.
scene.add(new THREE.AmbientLight(0xffffff, 0.7));
const dirLight = new THREE.DirectionalLight(0xffffff, 1);
dirLight.position.set(5, 10, 5);
scene.add(dirLight);

window.keyboardModel = null;
const loader = new GLTFLoader();

// Общая группа помогает одинаково выравнивать и масштабировать все модели.
const wrapper = new THREE.Group();
scene.add(wrapper);

// Функция доступна в HTML, потому что кнопки выбора размера находятся прямо в шаблоне страницы.
window.loadModel = function(filename) {
    // Удаляем только старую модель: свет, камера и управление остаются на месте.
    if (window.keyboardModel) {
        wrapper.remove(window.keyboardModel);
    }

    // Сначала сбрасываем масштаб, чтобы старая модель не влияла на размер новой.
    wrapper.scale.set(1, 1, 1);

    // Загружаем выбранную модель без остановки интерфейса.
    loader.load(`models/${filename}`, (gltf) => {
        window.keyboardModel = gltf.scene;
        
        // Считаем размер до добавления в общую группу, чтобы получить исходные размеры модели.
        const box = new THREE.Box3().setFromObject(window.keyboardModel);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());

        // Все варианты клавиатур размещаются внутри одной общей группы.
        wrapper.add(window.keyboardModel);
        
        // Ставим центр модели в середину, чтобы ее было удобно вращать.
        window.keyboardModel.position.x = -center.x;
        window.keyboardModel.position.y = -center.y;
        window.keyboardModel.position.z = -center.z;

        // Подгоняем все размеры клавиатур под одно окно просмотра.
        const maxDim = Math.max(size.x, size.y, size.z);
        if (maxDim > 0) {
            const scale = 5 / maxDim;
            wrapper.scale.set(scale, scale, scale);
        }

        // После смены размера возвращаем камеру в понятное начальное положение.
        camera.position.set(0, 2, 4);
        controls.target.set(0, 0, 0);
        controls.update();

        // Возвращаем выбранные цвета только после полной загрузки новой модели.
        if (typeof window.applyCurrentColors === 'function') {
            window.applyCurrentColors();
        }

        console.log(`Модель ${filename} идеально загрузилась!`);
    }, undefined, (error) => {
        console.error('Ошибка загрузки модели:', error);
    });
};

// При открытии конструктора сразу показываем стандартную модель клавиатуры.
window.loadModel('key100.gltf');

// Цикл нужен и без движения модели: он делает плавным управление камерой.
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}
animate();

// Определяем, по какой детали модели кликнул пользователь.
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

window.addEventListener('pointerdown', (event) => {
    // Не реагируем на клики вне 3D-окна, чтобы не красить модель при работе с обычными кнопками.
    const container = document.getElementById('preview-container');
    if (!container) return;

    // Считаем положение курсора относительно 3D-окна, а не всего браузера.
    const rect = container.getBoundingClientRect();
    
    // Проверяем границы окна, чтобы не передавать неверные координаты.
    if (event.clientX >= rect.left && event.clientX <= rect.right &&
        event.clientY >= rect.top && event.clientY <= rect.bottom) {
        
        // Переводим координаты в формат, который понимает Three.js: от -1 до 1.
        mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        // Ищем видимую деталь, на которую указывает курсор.
        raycaster.setFromCamera(mouse, camera);

        if (window.keyboardModel) {
            // Ищем во всей модели, потому что клавиши лежат внутри вложенных объектов.
            const intersects = raycaster.intersectObject(window.keyboardModel, true);
            
            if (intersects.length > 0) {
                // Берем ближайшую к камере деталь, по которой попал клик.
                const clickedMesh = intersects[0].object;
                
                // Передаем информацию о клике в интерфейс через отдельное событие.
                window.dispatchEvent(new CustomEvent('meshClicked', { detail: clickedMesh }));
            }
        }
    }
});

// Двойной клик ищет деталь тем же способом, но интерфейс воспринимает его как стирание цвета.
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
                // Отдельное событие не смешивает стирание с обычным выбором цвета.
                window.dispatchEvent(new CustomEvent('meshDoubleClicked', { detail: clickedMesh }));
            }
        }
    }
});

// При изменении окна обновляем камеру и холст, чтобы модель не растягивалась.
window.addEventListener('resize', () => {
    if (!container.clientWidth) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
});
