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
    const fingers = getExtendedFingers(landmarks);
    const extendedCount = Object.values(fingers).filter(v => v).length;
    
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
    
    // 🖐️ 张开五指：所有手指都伸出
    if (extendedCount === 5) {
        return 'openPalm';
    }
    
    // 默认：普通拖拽手势
    return 'drag';
}

// 手势状态管理
const gestureRecognition = {
    currentGesture: 'none',
    gestureHoldTime: 0,
    gestureThreshold: 500,      // 需要保持手势 500ms 才触发
    lastGestureTrigger: 0,
    cooldown: 1500,             // 触发后冷却 1.5 秒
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
        
        // 初始化 MediaPipe
        if (!hands) {
            initMediaPipeHands();
        }
        
        // 启动 MediaPipe Camera
        mediaPipeCamera = new Camera(videoElement, {
            onFrame: async () => {
                if (hands && cameraActive) {
                    await hands.send({ image: videoElement });
                }
            },
            width: 320,
            height: 240
        });
        
        await mediaPipeCamera.start();
        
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
    if (mediaPipeCamera) {
        mediaPipeCamera.stop();
        mediaPipeCamera = null;
    }
    
    if (videoElement.srcObject) {
        videoElement.srcObject.getTracks().forEach(track => track.stop());
        videoElement.srcObject = null;
    }
    
    cameraActive = false;
    cameraContainer.classList.add('hidden');
    gestureGuide.classList.add('hidden');
    cameraToggleBtn.textContent = '📷 开启手势';
    cameraToggleBtn.classList.remove('active');
    
    // 恢复自动旋转
    controls.autoRotate = true;
    gestureState.isDragging = false;
    gestureState.lastHandPosition = null;
    gestureState.lastPinchDistance = null;
}

// 摄像头开关按钮事件
cameraToggleBtn.addEventListener('click', () => {
    if (cameraActive) {
        stopCamera();
    } else {
        startCamera();
    }
});

// 动画循环
function animate(time) {
    requestAnimationFrame(animate);
    TWEEN.update(time);
    
    // 更新手势控制（独立于 MediaPipe 帧率，更丝滑）
    updateGestureControl();
    
    controls.update();
    
    // 轻微的呼吸动画
    const timeOffset = time * 0.0005;
    particles.rotation.x = Math.sin(timeOffset * 0.2) * 0.1;
    
    composer.render();
}

animate();
