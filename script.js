// 初始化场景、相机
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050505);
scene.fog = new THREE.FogExp2(0x050505, 0.002);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 60;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.toneMapping = THREE.ReinhardToneMapping;
document.getElementById('canvas-container').appendChild(renderer.domElement);

// 后期处理 Composer
const renderScene = new THREE.RenderPass(scene, camera);
const bloomPass = new THREE.UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    1.5, 0.4, 0.85
);
bloomPass.strength = 3.0;
bloomPass.radius = 0.5;
bloomPass.threshold = 0.05;

const composer = new THREE.EffectComposer(renderer);
composer.addPass(renderScene);
composer.addPass(bloomPass);

// 控制器
const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.autoRotate = true;
controls.autoRotateSpeed = 1.0;

// 粒子参数
const particleCount = 15000;
let currentShape = 'sphere';

// --- 数学几何体生成函数 ---
function getSpherePoints(count, radius) {
    const points = [];
    for (let i = 0; i < count; i++) {
        const phi = Math.acos(-1 + (2 * i) / count);
        const theta = Math.sqrt(count * Math.PI) * phi;
        const x = radius * Math.cos(theta) * Math.sin(phi);
        const y = radius * Math.sin(theta) * Math.sin(phi);
        const z = radius * Math.cos(phi);
        points.push(x, y, z);
    }
    return new Float32Array(points);
}

function getCubePoints(count, size) {
    const points = [];
    const halfSize = size / 2;
    for (let i = 0; i < count; i++) {
        const face = Math.floor(Math.random() * 6);
        const u = (Math.random() - 0.5) * size;
        const v = (Math.random() - 0.5) * size;
        let x, y, z;
        switch(face) {
            case 0: x = halfSize; y = u; z = v; break;
            case 1: x = -halfSize; y = u; z = v; break;
            case 2: x = u; y = halfSize; z = v; break;
            case 3: x = u; y = -halfSize; z = v; break;
            case 4: x = u; y = v; z = halfSize; break;
            case 5: x = u; y = v; z = -halfSize; break;
        }
        points.push(x, y, z);
    }
    return new Float32Array(points);
}

function getPyramidPoints(count, size) {
    const points = [];
    const height = size;
    const halfBase = size / 2;
    const apex = { x: 0, y: height / 2, z: 0 };
    const bl = { x: -halfBase, y: -height / 2, z: halfBase };
    const br = { x: halfBase, y: -height / 2, z: halfBase };
    const fl = { x: -halfBase, y: -height / 2, z: -halfBase };
    const fr = { x: halfBase, y: -height / 2, z: -halfBase };
    
    function randomPointInTriangle(v1, v2, v3) {
        let r1 = Math.random();
        let r2 = Math.random();
        if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
        const a = 1 - r1 - r2;
        return {
            x: a * v1.x + r1 * v2.x + r2 * v3.x,
            y: a * v1.y + r1 * v2.y + r2 * v3.y,
            z: a * v1.z + r1 * v2.z + r2 * v3.z
        };
    }
    
    for (let i = 0; i < count; i++) {
        const face = Math.floor(Math.random() * 5);
        let p;
        if (face < 4) {
            if (face === 0) p = randomPointInTriangle(apex, fl, fr);
            else if (face === 1) p = randomPointInTriangle(apex, fr, br);
            else if (face === 2) p = randomPointInTriangle(apex, br, bl);
            else p = randomPointInTriangle(apex, bl, fl);
        } else {
            p = { x: (Math.random() - 0.5) * size, y: -height / 2, z: (Math.random() - 0.5) * size };
        }
        points.push(p.x, p.y, p.z);
    }
    return new Float32Array(points);
}

const positions = {
    sphere: getSpherePoints(particleCount, 25),
    cube: getCubePoints(particleCount, 35),
    tetrahedron: getPyramidPoints(particleCount, 40)
};

// 创建粒子纹理
function getTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.2, 'rgba(255,255,255,0.8)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.2)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);
    const texture = new THREE.Texture(canvas);
    texture.needsUpdate = true;
    return texture;
}

// 创建几何体和材质
const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(positions.sphere.slice(), 3));

const material = new THREE.PointsMaterial({
    color: 0x00ffff,
    size: 0.4,
    map: getTexture(),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
});

const particles = new THREE.Points(geometry, material);
scene.add(particles);

// 动画变换
function transform(shapeName) {
    currentShape = shapeName;
    const targetPositions = positions[shapeName];
    const currentPositions = geometry.attributes.position.array;
    const tweenObj = { t: 0 };
    const startPositions = Float32Array.from(currentPositions);
    
    new TWEEN.Tween(tweenObj)
        .to({ t: 1 }, 1500)
        .easing(TWEEN.Easing.Quintic.InOut)
        .onUpdate(() => {
            for (let i = 0; i < particleCount * 3; i++) {
                currentPositions[i] = startPositions[i] + (targetPositions[i] - startPositions[i]) * tweenObj.t;
                if(tweenObj.t > 0.1 && tweenObj.t < 0.9) {
                    const noise = (Math.random() - 0.5) * 1.5 * Math.sin(tweenObj.t * Math.PI);
                    currentPositions[i] += noise;
                }
            }
            geometry.attributes.position.needsUpdate = true;
        })
        .start();
}

// UI 交互
document.querySelectorAll('.btn[data-shape]').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.btn[data-shape]').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        const shape = e.target.dataset.shape;
        if (shape !== currentShape) transform(shape);
    });
});

document.getElementById('colorPicker').addEventListener('input', (e) => {
    material.color.set(e.target.value);
});

document.getElementById('brightnessSlider').addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    bloomPass.strength = value;
    material.opacity = Math.min(1, 0.5 + (value / 5)); 
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
});

// 动画循环
function animate(time) {
    requestAnimationFrame(animate);
    TWEEN.update(time);
    controls.update();
    
    // 轻微的呼吸动画
    const timeOffset = time * 0.0005;
    particles.rotation.x = Math.sin(timeOffset * 0.2) * 0.1;
    
    composer.render();
}

animate();
