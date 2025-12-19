// 初始化场景、相机
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050505);
scene.fog = new THREE.FogExp2(0x050505, 0.002);

let camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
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

// ==================== 游戏模式相关代码 ====================
// 游戏状态
const gameState = {
    active: false,
    score: 0,
    bird: null,
    obstacles: [],
    gameSpeed: 0.1,
    lastObstacleTime: 0,
    obstacleInterval: 2000, // 毫秒
    gameOver: false
};

// 初始化游戏模式
function initGameMode() {
    // 隐藏原有UI（但保持摄像头容器可见）
    document.querySelector('.ui-container').style.display = 'none';
    document.getElementById('gesture-guide').style.display = 'none';
    
    // 清空场景中的粒子
    scene.remove(particles);
    
    // 设置游戏场景
    setupGameScene();
    
    // 标记游戏开始
    gameState.active = true;
    gameState.score = 0;
    gameState.gameOver = false;
    
    // 显示游戏UI
    showGameUI();
    
    // 确保摄像头容器可见
    document.getElementById('camera-container').style.display = 'block';
    
    // 初始化障碍物生成时间
    initializeGame();
}

// 设置游戏场景
function setupGameScene() {
    // 创建小鸟
    createBird();
    
    // 设置相机为2D正交视图
    setup2DCamera();
    
    // 禁用手势控制
    controls.enabled = false;
}

// 设置2D相机
function setup2DCamera() {
    // 移除原有的透视相机
    scene.remove(camera);
    
    // 创建正交相机
    const aspect = window.innerWidth / window.innerHeight;
    const newCamera = new THREE.OrthographicCamera(
        -aspect * 30, 
        aspect * 30, 
        30, 
        -30, 
        0.1, 
        1000
    );
    
    // 设置相机位置 - 侧视视角
    newCamera.position.set(0, 0, 50);
    newCamera.lookAt(0, 0, 0);
    
    // 锁定相机旋转
    newCamera.rotation.order = 'YXZ';
    newCamera.rotation.y = 0;
    newCamera.rotation.x = 0;
    newCamera.rotation.z = 0;
    
    // 将新相机添加到场景中
    scene.add(newCamera);
    
    // 更新全局相机引用
    camera = newCamera;
}

// 恢复3D相机
function restore3DCamera() {
    // 移除正交相机
    scene.remove(camera);
    
    // 创建透视相机
    const newCamera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    newCamera.position.z = 60;
    
    // 将新相机添加到场景中
    scene.add(newCamera);
    
    // 更新全局相机引用
    camera = newCamera;
}

// 创建小鸟
function createBird() {
    const birdGeometry = new THREE.SphereGeometry(1, 16, 16);
    const birdMaterial = new THREE.MeshBasicMaterial({ 
        color: 0x00ffff,
        transparent: true,
        opacity: 0.9
    });
    
    const bird = new THREE.Mesh(birdGeometry, birdMaterial);
    bird.position.set(0, 0, 0);
    scene.add(bird);
    
    gameState.bird = bird;
}

// 创建障碍物
function createObstacle() {
    // 创建两个方块组成障碍物，中间留出空隙
    const blockSize = 100; // 方块大小
    const gapSize = 8; // 中间空隙大小
    
    // 上方障碍物
    const topObstacleGeometry = new THREE.BoxGeometry(1, blockSize, 1);
    const topObstacleMaterial = new THREE.MeshBasicMaterial({ 
        color: 0xff00ff,
        transparent: true,
        opacity: 0.7
    });
    
    const topObstacle = new THREE.Mesh(topObstacleGeometry, topObstacleMaterial);
    
    // 下方障碍物
    const bottomObstacleGeometry = new THREE.BoxGeometry(1, blockSize, 1);
    const bottomObstacleMaterial = new THREE.MeshBasicMaterial({ 
        color: 0xff00ff,
        transparent: true,
        opacity: 0.7
    });
    
    const bottomObstacle = new THREE.Mesh(bottomObstacleGeometry, bottomObstacleMaterial);
    
    // 随机设置空隙的垂直位置
    const gapPosition = (Math.random() - 0.5) * 20; // 空隙中心位置，范围-10到10
    
    // 设置上方障碍物位置（在空隙上方）
    topObstacle.position.set(30, gapPosition + gapSize/2 + blockSize/2, 0);
    
    // 设置下方障碍物位置（在空隙下方）
    bottomObstacle.position.set(30, gapPosition - gapSize/2 - blockSize/2, 0);
    
    // 将障碍物添加到场景和游戏状态中
    scene.add(topObstacle);
    scene.add(bottomObstacle);
    gameState.obstacles.push({
        top: topObstacle,
        bottom: bottomObstacle,
        passed: false // 是否已被穿过
    });
}

// 更新游戏逻辑
function updateGame(time) {
    if (!gameState.active || gameState.gameOver) return;
    
    // 生成障碍物
    if (time - gameState.lastObstacleTime > gameState.obstacleInterval) {
        createObstacle();
        gameState.lastObstacleTime = time;
    }
    
    // 移动障碍物
    for (let i = gameState.obstacles.length - 1; i >= 0; i--) {
        const obstaclePair = gameState.obstacles[i];
            
        // 移动上下两个障碍物
        obstaclePair.top.position.x -= gameState.gameSpeed;
        obstaclePair.bottom.position.x -= gameState.gameSpeed;
            
        // 检查是否穿过障碍物
        if (obstaclePair.top.position.x < -5 && !obstaclePair.passed) {
            // 标记障碍物已被穿过
            obstaclePair.passed = true;
                
            // 增加分数
            gameState.score++;
            updateScoreDisplay();
        }
            
        // 移除超出屏幕的障碍物
        if (obstaclePair.top.position.x < -50) {
            scene.remove(obstaclePair.top);
            scene.remove(obstaclePair.bottom);
            gameState.obstacles.splice(i, 1);
        }
            
        // 碰撞检测
        if (gameState.bird && (checkCollision(gameState.bird, obstaclePair.top) || checkCollision(gameState.bird, obstaclePair.bottom))) {
            endGame();
        }
    }
}

// 确保在游戏开始时初始化障碍物生成时间
function initializeGame() {
    gameState.lastObstacleTime = performance.now();
}

// 控制小鸟飞行高度（通过手部垂直位置）
function controlBirdWithHandPosition(handY) {
    if (!gameState.active || gameState.gameOver || !gameState.bird) return;
    
    // 将手部垂直位置映射到小鸟的垂直位置
    // handY范围大约是0到1，需要映射到场景坐标
    const targetY = (handY - 0.5) * 30; // 映射到-15到15的范围
    
    // 直接设置小鸟位置（不需要平滑，因为手部跟踪已经平滑了）
    gameState.bird.position.y = Math.min(Math.max(targetY, -15), 15);
}

// 控制小鸟飞行高度（通过双指捏合距离） - 保留原函数以防需要回退
function controlBirdWithPinch(pinchDistance) {
    if (!gameState.active || gameState.gameOver || !gameState.bird) return;
    
    // 将捏合距离映射到小鸟的垂直位置
    const normalizedDistance = Math.min(Math.max(pinchDistance, 0), 1); // 归一化到0-1之间
    const targetY = (normalizedDistance - 0.5) * 10; // 映射到-5到5的范围
    
    // 平滑移动小鸟
    gameState.bird.position.y += (targetY - gameState.bird.position.y) * 0.1;
    
    // 限制小鸟的垂直移动范围
    gameState.bird.position.y = Math.min(Math.max(gameState.bird.position.y, -15), 15);
}

// 碰撞检测
function checkCollision(bird, obstacle) {
    // 简单的碰撞检测
    const birdBox = new THREE.Box3().setFromObject(bird);
    const obstacleBox = new THREE.Box3().setFromObject(obstacle);
    
    return birdBox.intersectsBox(obstacleBox);
}

// 结束游戏
function endGame() {
    gameState.gameOver = true;
    
    // 更新最高分记录
    updateHighScore();
    
    showGameOverDialog();
}

// 更新最高分记录
function updateHighScore() {
    const currentScore = gameState.score;
    const highScore = localStorage.getItem('birdGameHighScore') || 0;
    
    if (currentScore > highScore) {
        localStorage.setItem('birdGameHighScore', currentScore);
    }
}

// 获取最高分
function getHighScore() {
    return localStorage.getItem('birdGameHighScore') || 0;
}

// 显示游戏结束对话框
function showGameOverDialog() {
    // 创建或获取游戏结束对话框
    let gameOverDialog = document.getElementById('game-over-dialog');
    if (!gameOverDialog) {
        gameOverDialog = document.createElement('div');
        gameOverDialog.id = 'game-over-dialog';
        gameOverDialog.className = 'game-over-dialog';
        document.body.appendChild(gameOverDialog);
    }
    
    // 获取最高分
    const highScore = getHighScore();
    const isNewRecord = gameState.score > highScore;
    
    // 设置对话框内容
    gameOverDialog.innerHTML = `
        <div class="game-over-content">
            <h2>游戏结束</h2>
            <p>得分: <span id="final-score">${gameState.score}</span></p>
            <p>最高分: <span id="high-score">${highScore}</span> ${isNewRecord ? '🎉 新纪录!' : ''}</p>
            <div class="dialog-buttons">
                <button id="restart-button" class="btn">重新开始</button>
                <button id="exit-button" class="btn">退出游戏</button>
            </div>
        </div>
    `;
    
    // 显示对话框
    gameOverDialog.style.display = 'block';
    
    // 绑定按钮事件
    document.getElementById('restart-button').addEventListener('click', restartGame);
    document.getElementById('exit-button').addEventListener('click', exitGame);
}

// 重新开始游戏
function restartGame() {
    // 隐藏游戏结束对话框
    const gameOverDialog = document.getElementById('game-over-dialog');
    if (gameOverDialog) {
        gameOverDialog.style.display = 'none';
    }
    
    // 清理场景
    cleanupGameScene();
    
    // 重新初始化游戏
    initGameMode();
}

// 退出游戏
function exitGame() {
    // 隐藏游戏结束对话框
    const gameOverDialog = document.getElementById('game-over-dialog');
    if (gameOverDialog) {
        gameOverDialog.style.display = 'none';
    }
    
    // 清理场景
    cleanupGameScene();
    
    // 恢复原始场景
    restoreOriginalScene();
}

// 清理游戏场景
function cleanupGameScene() {
    // 移除小鸟
    if (gameState.bird) {
        scene.remove(gameState.bird);
        gameState.bird = null;
    }
    
    // 移除所有障碍物
    for (const obstaclePair of gameState.obstacles) {
        scene.remove(obstaclePair.top);
        scene.remove(obstaclePair.bottom);
    }
    gameState.obstacles = [];
    
    // 重置游戏状态
    gameState.active = false;
    gameState.score = 0;
    gameState.gameOver = false;
    
    // 隐藏游戏UI
    hideGameUI();
}

// 恢复原始场景
function restoreOriginalScene() {
    // 显示原有UI
    document.querySelector('.ui-container').style.display = 'block';
    document.getElementById('camera-container').style.display = 'block';
    document.getElementById('gesture-guide').style.display = 'block';
    
    // 重新添加粒子
    scene.add(particles);
    
    // 恢复3D相机
    restore3DCamera();
    
    // 启用手势控制
    controls.enabled = true;
    
    // 恢复自动旋转
    controls.autoRotate = true;
    
    // 隐藏游戏相关的UI元素
    hideGameUI();
    
    // 确保摄像头容器可见
    document.getElementById('camera-container').style.display = 'block';
}

// 隐藏游戏UI
function hideGameUI() {
    // 隐藏得分显示
    const gameUI = document.getElementById('game-ui');
    if (gameUI) {
        gameUI.style.display = 'none';
    }
    
    // 隐藏游戏结束对话框
    const gameOverDialog = document.getElementById('game-over-dialog');
    if (gameOverDialog) {
        gameOverDialog.style.display = 'none';
    }
    
    // 隐藏游戏规则
    const gameRules = document.getElementById('game-rules');
    if (gameRules) {
        gameRules.style.display = 'none';
    }
    
    // 隐藏双指控制提示
    const pinchHint = document.getElementById('pinch-control-hint');
    if (pinchHint) {
        pinchHint.style.display = 'none';
    }
}

// 显示游戏UI
function showGameUI() {
    // 创建或获取游戏UI
    let gameUI = document.getElementById('game-ui');
    if (!gameUI) {
        gameUI = document.createElement('div');
        gameUI.id = 'game-ui';
        gameUI.className = 'game-ui';
        document.body.appendChild(gameUI);
    }
    
    // 设置UI内容
    gameUI.innerHTML = `
        <div class="score-display">
            得分: <span id="score-value">${gameState.score}</span>
        </div>
        <button id="exit-game-button" class="btn exit-game-btn">退出游戏</button>
    `;
    
    // 显示UI
    gameUI.style.display = 'block';
    
    // 绑定退出按钮事件
    document.getElementById('exit-game-button').addEventListener('click', exitGame);
    
    // 确保摄像头容器可见
    document.getElementById('camera-container').style.display = 'block';
    
    // 确保Canvas可见
    gestureCanvas.classList.add('show');
}

// 更新分数显示
function updateScoreDisplay() {
    const scoreValue = document.getElementById('score-value');
    if (scoreValue) {
        scoreValue.textContent = gameState.score;
    }
    
    // 确保游戏UI可见
    const gameUI = document.getElementById('game-ui');
    if (gameUI) {
        gameUI.style.display = 'block';
    }
}

// ============= 手势控制部分 =============
let cameraActive = false;
let mediaPipeCamera = null;
let hands = null;

// 手势状态 - 优化版本
const gestureState = {
    isHandDetected: false,
    // 原始位置
    rawPosition: { x: 0.5, y: 0.5 },
    // 平滑后的位置
    smoothPosition: { x: 0.5, y: 0.5 },
    // 目标位置（用于插值）
    targetPosition: { x: 0.5, y: 0.5 },
    // 上一帧位置
    lastPosition: { x: 0.5, y: 0.5 },
    // 速度（用于惯性）
    velocity: { x: 0, y: 0 },
    // 缩放相关
    rawPinchDistance: 0,
    smoothPinchDistance: 0,
    lastPinchDistance: 0,
    // 状态标志
    isDragging: false,
    hasInitialized: false,
    // 惯性动画
    inertiaActive: false,
    // 平滑参数
    smoothFactor: 0.15,          // 位置平滑（越小越平滑）
    pinchSmoothFactor: 0.2,     // 缩放平滑
    inertiaDamping: 0.92,       // 惯性衰减
    inertiaThreshold: 0.0001    // 惯性停止阈值
};

// DOM 元素
const cameraToggleBtn = document.getElementById('cameraToggle');
const cameraContainer = document.getElementById('camera-container');
const videoElement = document.getElementById('webcam');
const gestureCanvas = document.getElementById('gesture-canvas');
const cameraStatus = document.getElementById('camera-status');
const gestureGuide = document.getElementById('gesture-guide');
const gestureCtx = gestureCanvas.getContext('2d');

// ============= 手势识别函数 =============

// 判断手指是否伸直
function isFingerExtended(landmarks, fingerTip, fingerPip, fingerMcp) {
    // 指尖到手腕的距离 vs 指根到手腕的距离
    const tipToWrist = Math.hypot(
        landmarks[fingerTip].x - landmarks[0].x,
        landmarks[fingerTip].y - landmarks[0].y
    );
    const pipToWrist = Math.hypot(
        landmarks[fingerPip].x - landmarks[0].x,
        landmarks[fingerPip].y - landmarks[0].y
    );
    return tipToWrist > pipToWrist;
}

// 判断大拇指是否伸直（特殊处理）
function isThumbExtended(landmarks) {
    const thumbTip = landmarks[4];
    const thumbIp = landmarks[3];
    const thumbMcp = landmarks[2];
    const indexMcp = landmarks[5];
    
    // 拇指指尖到食指根部的距离
    const dist = Math.hypot(thumbTip.x - indexMcp.x, thumbTip.y - indexMcp.y);
    return dist > 0.1;
}

// 判断是否为OK手势（拇指和食指形成圆环）
function isOkGesture(landmarks) {
    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    const thumbMcp = landmarks[2];
    const indexMcp = landmarks[5];
    
    // 计算拇指和食指指尖之间的距离
    const tipDistance = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y);
    
    // 检查其他手指是否弯曲
    const middleExtended = isFingerExtended(landmarks, 12, 10, 9);
    const ringExtended = isFingerExtended(landmarks, 16, 14, 13);
    const pinkyExtended = isFingerExtended(landmarks, 20, 18, 17);
    
    // OK手势：拇指和食指接近形成圆环，其他手指弯曲
    return tipDistance < 0.08 && !middleExtended && !ringExtended && !pinkyExtended;
}

// 获取伸出的手指数量
function getExtendedFingers(landmarks) {
    const fingers = {
        thumb: isThumbExtended(landmarks),
        index: isFingerExtended(landmarks, 8, 6, 5),    // 食指
        middle: isFingerExtended(landmarks, 12, 10, 9), // 中指
        ring: isFingerExtended(landmarks, 16, 14, 13),  // 无名指
        pinky: isFingerExtended(landmarks, 20, 18, 17)  // 小指
    };
    return fingers;
}

// 识别特定手势
function recognizeGesture(landmarks) {
    // 检查是否为小拇指手势（只有小拇指伸出）
    const fingers = getExtendedFingers(landmarks);
    
    // 🤏 竖起小拇指：只有小拇指伸出，其他手指弯曲
    if (!fingers.thumb && !fingers.index && !fingers.middle && !fingers.ring && fingers.pinky) {
        return 'pinky';
    }
    
    // 🖐️ 张开五指：所有手指都伸出
    const extendedCount = Object.values(fingers).filter(v => v).length;
    if (extendedCount === 5) {
        return 'openPalm';
    }
    
    // 👍 竖大拇指：只有拇指伸出
    if (fingers.thumb && !fingers.index && !fingers.middle && !fingers.ring && !fingers.pinky) {
        return 'thumbsUp';
    }
    
    // ✌️ 比V：食指和中指伸出，其他收起
    if (!fingers.thumb && fingers.index && fingers.middle && !fingers.ring && !fingers.pinky) {
        return 'victory';
    }
    
    // ✊ 握拳：所有手指都收起
    if (extendedCount === 0) {
        return 'fist';
    }
    
    // 默认：普通拖拽手势
    return 'drag';
}

// 手势状态管理
const gestureRecognition = {
    currentGesture: 'none',
    gestureHoldTime: 0,
    gestureThreshold: 300,      // 需要保持手势 300ms 才触发（加快响应速度）
    lastGestureTrigger: 0,
    cooldown: 1000,             // 触发后冷却 1 秒
    gameModeCooldown: 0,        // 游戏模式触发冷却
    gameModeThreshold: 300,     // 游戏模式触发阈值（加快响应速度）
    shapes: ['sphere', 'cube', 'tetrahedron']
};

// 处理识别到的手势
function handleGesture(gesture, currentTime) {
    // 冷却中
    if (currentTime - gestureRecognition.lastGestureTrigger < gestureRecognition.cooldown) {
        return;
    }
    
    // 如果是拖拽手势，不处理
    if (gesture === 'drag') {
        gestureRecognition.currentGesture = 'none';
        gestureRecognition.gestureHoldTime = 0;
        return;
    }
    
    // 检查是否是同一个手势
    if (gesture === gestureRecognition.currentGesture) {
        gestureRecognition.gestureHoldTime += 16; // 约 60fps
        
        // 达到阈值，触发动作
        if (gestureRecognition.gestureHoldTime >= gestureRecognition.gestureThreshold) {
            triggerGestureAction(gesture);
            gestureRecognition.lastGestureTrigger = currentTime;
            gestureRecognition.gestureHoldTime = 0;
        }
    } else {
        gestureRecognition.currentGesture = gesture;
        gestureRecognition.gestureHoldTime = 0;
    }
    
    // 特殊处理小拇指手势以进入游戏模式
    if (gesture === 'pinky') {
        gestureRecognition.gameModeCooldown += 16;
        
        // 达到游戏模式触发阈值
        if (gestureRecognition.gameModeCooldown >= gestureRecognition.gameModeThreshold) {
            enterGameMode();
            gestureRecognition.gameModeCooldown = 0;
        }
    } else {
        gestureRecognition.gameModeCooldown = 0;
    }
}

// 触发手势对应的动作
function triggerGestureAction(gesture) {
    let targetShape = null;
    let message = '';
    
    switch (gesture) {
        case 'thumbsUp':
            targetShape = 'sphere';
            message = '👍 切换到球体！';
            break;
        case 'victory':
            targetShape = 'cube';
            message = '✌️ 切换到立方体！';
            break;
        case 'fist':
            targetShape = 'tetrahedron';
            message = '✊ 切换到金字塔！';
            break;
        case 'openPalm':
            // 随机切换到不同的形状
            const otherShapes = gestureRecognition.shapes.filter(s => s !== currentShape);
            targetShape = otherShapes[Math.floor(Math.random() * otherShapes.length)];
            message = '🖐️ 随机切换！';
            break;
    }
    
    if (targetShape && targetShape !== currentShape) {
        // 更新按钮状态
        document.querySelectorAll('.btn[data-shape]').forEach(b => b.classList.remove('active'));
        document.querySelector(`.btn[data-shape="${targetShape}"]`)?.classList.add('active');
        
        // 执行变换
        transform(targetShape);
        
        // 显示提示
        showGestureNotification(message);
    }
}

// 进入游戏模式
function enterGameMode() {
    // 显示提示
    showGestureNotification('🎮 即将进入游戏模式...');
    
    // 延迟进入游戏模式
    setTimeout(() => {
        initGameMode();
        // 显示游戏规则
        showGameRules();
        // 确保游戏UI可见
        const gameUI = document.getElementById('game-ui');
        if (gameUI) {
            gameUI.style.display = 'block';
        }
    }, 1500);
}

// 显示游戏规则
function showGameRules() {
    // 创建或获取游戏规则提示
    let gameRules = document.getElementById('game-rules');
    if (!gameRules) {
        gameRules = document.createElement('div');
        gameRules.id = 'game-rules';
        gameRules.className = 'game-rules';
        document.body.appendChild(gameRules);
    }
    
    // 设置规则内容
    gameRules.innerHTML = `
        <div class="rules-content">
            <h3>游戏副本操作指南</h3>
            <p>👆 双指捏合控制小鸟高度</p>
            <p>🏆 穿过障碍物得分</p>
            <p>💥 碰撞障碍物游戏结束</p>
            <button id="close-rules" class="btn">开始游戏</button>
        </div>
    `;
    
    // 显示规则
    gameRules.style.display = 'block';
    
    // 绑定关闭按钮事件
    document.getElementById('close-rules').addEventListener('click', () => {
        gameRules.style.display = 'none';
        
        // 开始生成障碍物
        startObstacleGeneration();
    });
}

// 开始生成障碍物
function startObstacleGeneration() {
    // 确保游戏状态活跃
    if (gameState.active && !gameState.gameOver) {
        // 设置初始时间
        gameState.lastObstacleTime = performance.now();
    }
}

// 显示手势触发通知
function showGestureNotification(message) {
    // 创建或获取通知元素
    let notification = document.getElementById('gesture-notification');
    if (!notification) {
        notification = document.createElement('div');
        notification.id = 'gesture-notification';
        notification.className = 'gesture-notification';
        document.body.appendChild(notification);
    }
    
    notification.textContent = message;
    notification.classList.add('show');
    
    setTimeout(() => {
        notification.classList.remove('show');
    }, 1500);
}

// 初始化 MediaPipe Hands - 优化配置
function initMediaPipeHands() {
    hands = new Hands({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
    });
    
    hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 0,           // 降低复杂度，提升帧率（0=Lite, 1=Full）
        minDetectionConfidence: 0.6,  // 稍微降低，减少丢帧
        minTrackingConfidence: 0.5
    });
    
    hands.onResults(onHandResults);
}

// 处理手势识别结果 - 优化版本
function onHandResults(results) {
    // 清除画布
    gestureCtx.clearRect(0, 0, gestureCanvas.width, gestureCanvas.height);
    
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];
        
        // 简化绘制，提升性能
        drawHandLandmarksSimple(landmarks);
        
        // 获取关键点
        const indexTip = landmarks[8];  // 食指指尖
        const thumbTip = landmarks[4];  // 拇指指尖
        
        // 计算拇指和食指之间的距离（用于缩放）
        const rawPinchDistance = Math.hypot(
            indexTip.x - thumbTip.x,
            indexTip.y - thumbTip.y
        );
        
        // 计算手掌中心位置（用于拖拽）- 使用更多点取平均，更稳定
        const palmCenter = {
            x: (landmarks[0].x + landmarks[5].x + landmarks[9].x + landmarks[13].x + landmarks[17].x) / 5,
            y: (landmarks[0].y + landmarks[5].y + landmarks[9].y + landmarks[13].y + landmarks[17].y) / 5
        };
        
        // 更新原始位置
        gestureState.rawPosition.x = palmCenter.x;
        gestureState.rawPosition.y = palmCenter.y;
        gestureState.rawPinchDistance = rawPinchDistance;
        
        // 首次检测到手，初始化位置
        if (!gestureState.hasInitialized) {
            gestureState.smoothPosition.x = palmCenter.x;
            gestureState.smoothPosition.y = palmCenter.y;
            gestureState.targetPosition.x = palmCenter.x;
            gestureState.targetPosition.y = palmCenter.y;
            gestureState.lastPosition.x = palmCenter.x;
            gestureState.lastPosition.y = palmCenter.y;
            gestureState.smoothPinchDistance = rawPinchDistance;
            gestureState.lastPinchDistance = rawPinchDistance;
            gestureState.hasInitialized = true;
            gestureState.velocity.x = 0;
            gestureState.velocity.y = 0;
        }
        
        // 更新目标位置（MediaPipe 的输出）
        gestureState.targetPosition.x = palmCenter.x;
        gestureState.targetPosition.y = palmCenter.y;
        
        // 平滑缩放距离
        gestureState.smoothPinchDistance += (rawPinchDistance - gestureState.smoothPinchDistance) * gestureState.pinchSmoothFactor;
        
        gestureState.isHandDetected = true;
        gestureState.inertiaActive = false;
        
        // 停止自动旋转
        if (!gestureState.isDragging) {
            controls.autoRotate = false;
            gestureState.isDragging = true;
        }
        
        // 在游戏模式下使用独立的手势控制逻辑
        if (gameState.active && !gameState.gameOver) {
            // 更新状态显示为游戏模式
            cameraStatus.textContent = '🎮 游戏模式中';
            cameraStatus.className = 'camera-status detecting';
        } else {
            // 识别特殊手势并处理
            const gesture = recognizeGesture(landmarks);
            handleGesture(gesture, performance.now());
            
            // 更新状态显示
            const gestureNames = {
                'thumbsUp': '👍 竖大拇指',
                'victory': '✌️ 比V',
                'fist': '✊ 握拳',
                'openPalm': '🖐️ 张开五指',
                'drag': '✋ 拖拽中'
            };
            cameraStatus.textContent = gestureNames[gesture] || '✋ 手势控制中';
            cameraStatus.className = 'camera-status detecting';
        }
        
    } else {
        // 没有检测到手
        if (gestureState.isHandDetected) {
            // 刚刚失去追踪，启动惯性
            gestureState.inertiaActive = true;
        }
        
        gestureState.isHandDetected = false;
        gestureState.hasInitialized = false;
        
        cameraStatus.textContent = '👋 请将手放入画面';
        cameraStatus.className = 'camera-status no-hand';
    }
}

// 在动画循环中更新手势控制 - 独立于 MediaPipe 帧率
function updateGestureControl() {
    if (!cameraActive) return;
    
    if (gestureState.isHandDetected) {
        // 平滑插值位置
        gestureState.smoothPosition.x += (gestureState.targetPosition.x - gestureState.smoothPosition.x) * gestureState.smoothFactor;
        gestureState.smoothPosition.y += (gestureState.targetPosition.y - gestureState.smoothPosition.y) * gestureState.smoothFactor;
        
        // 计算速度（用于惯性）
        gestureState.velocity.x = gestureState.smoothPosition.x - gestureState.lastPosition.x;
        gestureState.velocity.y = gestureState.smoothPosition.y - gestureState.lastPosition.y;
        
        // 应用旋转
        const deltaX = gestureState.velocity.x * 8;
        const deltaY = gestureState.velocity.y * 8;
        
        if (Math.abs(deltaX) > 0.0001 || Math.abs(deltaY) > 0.0001) {
            applyRotation(deltaX, deltaY);
        }
        
        // 处理缩放
        const pinchDelta = gestureState.smoothPinchDistance - gestureState.lastPinchDistance;
        if (Math.abs(pinchDelta) > 0.002) {
            applyZoom(pinchDelta);
        }
        
        // 如果在游戏模式下，控制小鸟飞行
        if (gameState.active && !gameState.gameOver) {
            // 使用手部垂直位置控制小鸟
            const handY = gestureState.smoothPosition.y;
            controlBirdWithHandPosition(handY);
            
            // 在游戏模式下禁用摄像头旋转和缩放
            return;
        }
        
        // 应用旋转
        const delta_x = gestureState.velocity.x * 8;
        const delta_y = gestureState.velocity.y * 8;
        
        if (Math.abs(delta_x) > 0.0001 || Math.abs(delta_y) > 0.0001) {
            applyRotation(delta_x, delta_y);
        }
        
        // 处理缩放
        const pinch_delta = gestureState.smoothPinchDistance - gestureState.lastPinchDistance;
        if (Math.abs(pinch_delta) > 0.002) {
            applyZoom(pinch_delta);
        }
        
        // 更新上一帧状态
        gestureState.lastPosition.x = gestureState.smoothPosition.x;
        gestureState.lastPosition.y = gestureState.smoothPosition.y;
        gestureState.lastPinchDistance = gestureState.smoothPinchDistance;
        
    } else if (gestureState.inertiaActive) {
        // 惯性动画
        gestureState.velocity.x *= gestureState.inertiaDamping;
        gestureState.velocity.y *= gestureState.inertiaDamping;
        
        const speed = Math.hypot(gestureState.velocity.x, gestureState.velocity.y);
        
        if (speed > gestureState.inertiaThreshold) {
            applyRotation(gestureState.velocity.x * 8, gestureState.velocity.y * 8);
        } else {
            // 惯性结束，恢复自动旋转
            gestureState.inertiaActive = false;
            gestureState.isDragging = false;
            controls.autoRotate = true;
        }
    }
}

// 应用旋转
function applyRotation(deltaX, deltaY) {
    const spherical = new THREE.Spherical();
    spherical.setFromVector3(camera.position);
    spherical.theta -= deltaX * 2;
    spherical.phi += deltaY * 2;
    spherical.phi = Math.max(0.1, Math.min(Math.PI - 0.1, spherical.phi));
    camera.position.setFromSpherical(spherical);
    camera.lookAt(scene.position);
}

// 应用缩放
function applyZoom(pinchDelta) {
    const zoomFactor = 1 - pinchDelta * 2;
    camera.position.multiplyScalar(zoomFactor);
    
    // 限制缩放范围
    const distance = camera.position.length();
    if (distance < 30) {
        camera.position.normalize().multiplyScalar(30);
    } else if (distance > 150) {
        camera.position.normalize().multiplyScalar(150);
    }
}

// 简化版手部绘制 - 提升性能
function drawHandLandmarksSimple(landmarks) {
    const w = gestureCanvas.width;
    const h = gestureCanvas.height;
    
    // 只绘制关键连接线（简化版）
    gestureCtx.strokeStyle = 'rgba(0, 255, 255, 0.6)';
    gestureCtx.lineWidth = 2;
    gestureCtx.beginPath();
    
    // 手掌轮廓
    const palmPoints = [0, 5, 9, 13, 17, 0];
    gestureCtx.moveTo(landmarks[0].x * w, landmarks[0].y * h);
    palmPoints.forEach(i => {
        gestureCtx.lineTo(landmarks[i].x * w, landmarks[i].y * h);
    });
    
    // 食指
    [5, 6, 7, 8].forEach((i, idx) => {
        if (idx === 0) gestureCtx.moveTo(landmarks[i].x * w, landmarks[i].y * h);
        else gestureCtx.lineTo(landmarks[i].x * w, landmarks[i].y * h);
    });
    
    // 拇指
    gestureCtx.moveTo(landmarks[0].x * w, landmarks[0].y * h);
    [1, 2, 3, 4].forEach(i => {
        gestureCtx.lineTo(landmarks[i].x * w, landmarks[i].y * h);
    });
    
    gestureCtx.stroke();
    
    // 只高亮拇指和食指指尖
    gestureCtx.fillStyle = '#ff6464';
    [4, 8].forEach(index => {
        gestureCtx.beginPath();
        gestureCtx.arc(landmarks[index].x * w, landmarks[index].y * h, 8, 0, Math.PI * 2);
        gestureCtx.fill();
    });
    
    // 绘制捏合连线
    gestureCtx.strokeStyle = '#ffff00';
    gestureCtx.lineWidth = 3;
    gestureCtx.beginPath();
    gestureCtx.moveTo(landmarks[4].x * w, landmarks[4].y * h);
    gestureCtx.lineTo(landmarks[8].x * w, landmarks[8].y * h);
    gestureCtx.stroke();
    
    // 如果是小拇指手势，添加特殊标记
    const gesture = recognizeGesture(landmarks);
    if (gesture === 'pinky') {
        gestureCtx.strokeStyle = '#ffd700';
        gestureCtx.lineWidth = 4;
        gestureCtx.beginPath();
        // 绘制一个表示小拇指的标记
        gestureCtx.arc(landmarks[20].x * w, landmarks[20].y * h, 15, 0, Math.PI * 2);
        gestureCtx.stroke();
    }
}

// 启动摄像头
async function startCamera() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 320, height: 240, facingMode: 'user' }
        });
        
        videoElement.srcObject = stream;
        await videoElement.play();
        
        // 设置画布尺寸
        gestureCanvas.width = 320;
        gestureCanvas.height = 240;
        
        // 显示手势Canvas
        gestureCanvas.classList.add('show');
        
        // 初始化 MediaPipe
        if (!hands) {
            initMediaPipeHands();
        }
        
        // 启动 MediaPipe Camera
        mediaPipeCamera = new Camera(videoElement, {
            onFrame: async () => {
                if (hands && cameraActive) {
                    try {
                        await hands.send({ image: videoElement });
                    } catch (error) {
                        console.warn('MediaPipe hands processing error:', error);
                    }
                }
            },
            width: 320,
            height: 240
        });
        
        try {
            await mediaPipeCamera.start();
        } catch (error) {
            console.error('Failed to start MediaPipe camera:', error);
            throw error;
        }
        
        cameraActive = true;
        cameraContainer.classList.remove('hidden');
        gestureGuide.classList.remove('hidden');
        cameraToggleBtn.textContent = '📷 关闭手势';
        cameraToggleBtn.classList.add('active');
        cameraStatus.textContent = '正在初始化...';
        
    } catch (error) {
        console.error('摄像头启动失败:', error);
        alert('无法访问摄像头，请确保已授予权限。');
    }
}

// 停止摄像头
function stopCamera() {
    try {
        if (mediaPipeCamera) {
            mediaPipeCamera.stop();
            mediaPipeCamera = null;
        }
        
        if (videoElement.srcObject) {
            const tracks = videoElement.srcObject.getTracks();
            tracks.forEach(track => {
                try {
                    track.stop();
                } catch (error) {
                    console.warn('Error stopping track:', error);
                }
            });
            videoElement.srcObject = null;
        }
        
        cameraActive = false;
        cameraContainer.classList.add('hidden');
        gestureGuide.classList.add('hidden');
        cameraToggleBtn.textContent = '📷 开启手势';
        cameraToggleBtn.classList.remove('active');
        
        // 隐藏手势Canvas
        gestureCanvas.classList.remove('show');
        
        // 恢复自动旋转
        controls.autoRotate = true;
        gestureState.isDragging = false;
        gestureState.lastHandPosition = null;
        gestureState.lastPinchDistance = null;
    } catch (error) {
        console.error('Error stopping camera:', error);
    }
}

// 摄像头开关按钮事件
cameraToggleBtn.addEventListener('click', async () => {
    try {
        if (cameraActive) {
            stopCamera();
        } else {
            await startCamera();
        }
    } catch (error) {
        console.error('Error toggling camera:', error);
        alert('摄像头操作失败，请重试。');
    }
});

// 动画循环
function animate(time) {
    requestAnimationFrame(animate);
    TWEEN.update(time);
    
    // 更新手势控制（独立于 MediaPipe 帧率，更丝滑）
    updateGestureControl();
    
    // 更新游戏逻辑
    updateGame(time);
    
    // 在游戏模式下锁定相机控制
    if (!gameState.active) {
        controls.update();
    }
    
    // 轻微的呼吸动画
    const timeOffset = time * 0.0005;
    particles.rotation.x = Math.sin(timeOffset * 0.2) * 0.1;
    
    composer.render();
}

animate();
