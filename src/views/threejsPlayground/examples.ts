export interface PlaygroundExample {
  id: string;
  title: string;
  englishTitle: string;
  group: string;
  description: string;
  hint: string;
  code: string;
}

/** Keep the complete setup visible and editable in every lesson. */
const createCode = (body: string, cameraPosition = "4, 3, 6", lighting = true) => `// 创建场景、透视相机与渲染器
const scene = new THREE.Scene();
scene.background = new THREE.Color("#101827");

const camera = new THREE.PerspectiveCamera(
  45, width / height, 0.1, 100
);
camera.position.set(${cameraPosition});
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
${
  lighting
    ? `
// 柔和的环境光与主光，让物体呈现立体感
scene.add(new THREE.HemisphereLight(0xc6e7ff, 0x26324a, 2));
const light = new THREE.DirectionalLight(0xffffff, 3);
light.position.set(4, 6, 5);
scene.add(light);
`
    : ""
}
${body.trim()}

// Playground 负责画布尺寸、逐帧渲染与资源清理
mount({ scene, camera, renderer });
`;

export const examples: PlaygroundExample[] = [
  {
    id: "scene",
    title: "场景",
    englishTitle: "Scene",
    group: "基础入门",
    description: "Scene 是三维世界的容器。将物体、灯光和辅助线加入场景，再通过相机观察它们。",
    hint: "修改 background 的颜色，或调整立方体的大小与颜色，再点击运行。",
    code: createCode(`// 几何体定义形状，材质定义表面，Mesh 将两者组合
const geometry = new THREE.BoxGeometry(1.65, 1.65, 1.65);
const material = new THREE.MeshStandardMaterial({
  color: "#6ee7d1",
  roughness: 0.3,
  metalness: 0.2
});
const cube = new THREE.Mesh(geometry, material);
scene.add(cube);

// 网格与坐标轴帮助建立空间感：X 红 / Y 绿 / Z 蓝
const grid = new THREE.GridHelper(10, 20, 0x35526b, 0x223047);
grid.position.y = -1.1;
scene.add(grid);
scene.add(new THREE.AxesHelper(2.7));

// onFrame 是 Playground 的逐帧回调，delta 的单位为秒
onFrame(({ delta }) => {
  cube.rotation.y += delta * 0.45;
  cube.rotation.x += delta * 0.15;
});`)
  },
  {
    id: "camera",
    title: "透视相机",
    englishTitle: "PerspectiveCamera",
    group: "基础入门",
    description: "透视相机模拟近大远小。fov 控制视野角度，near 与 far 定义可见的距离范围。",
    hint: "把相机的 45 度视野改为 75，观察空间感的变化；也可修改 camera.position。",
    code: createCode(
      `// 相同大小的立方体沿纵深排列，远处看起来更小
const colors = [0x6ee7d1, 0x60a5fa, 0xa78bfa, 0xfbba74];
colors.forEach((color, index) => {
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color })
  );
  cube.position.set(index % 2 === 0 ? -1 : 1, 0, -index * 2);
  scene.add(cube);
});

const grid = new THREE.GridHelper(20, 20, 0x44657a, 0x24354c);
grid.position.set(0, -0.6, -3);
scene.add(grid);

// 修改 fov 后，需要更新投影矩阵
camera.fov = 45;
camera.updateProjectionMatrix();
camera.lookAt(0, 0, -3);`,
      "3, 2.4, 7"
    )
  },
  {
    id: "renderer",
    title: "渲染器",
    englishTitle: "WebGLRenderer",
    group: "基础入门",
    description: "Renderer 将场景与相机转换为画布中的像素。抗锯齿、像素比和色调映射共同影响最终画质。",
    hint: "调整 toneMappingExposure 的值（如 0.5 或 1.8），对比画面的曝光效果。",
    code: createCode(`// 将高动态范围的亮度映射到屏幕可显示的范围
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const knot = new THREE.Mesh(
  new THREE.TorusKnotGeometry(1, 0.3, 128, 24),
  new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0c4166,
    emissiveIntensity: 0.5,
    metalness: 0.5,
    roughness: 0.22
  })
);
scene.add(knot);

const ring = new THREE.Mesh(
  new THREE.TorusGeometry(2.1, 0.025, 8, 100),
  new THREE.MeshBasicMaterial({ color: 0x5b85b8 })
);
ring.rotation.x = Math.PI / 2;
ring.position.y = -1.7;
scene.add(ring);

onFrame(({ delta }) => {
  knot.rotation.y += delta * 0.35;
});`)
  },
  {
    id: "geometry",
    title: "几何体",
    englishTitle: "Geometry",
    group: "构建物体",
    description: "几何体描述物体的顶点与三角面。Three.js 提供立方体、球体、圆环等常见形状。",
    hint: "将 SphereGeometry 的分段数 32、24 改为 8、6，观察球面的变化。",
    code: createCode(
      `// 三种几何体共享一种材质；线框显示三角面结构
const geometries = [
  new THREE.BoxGeometry(1.25, 1.25, 1.25, 2, 2, 2),
  new THREE.SphereGeometry(0.85, 32, 24),
  new THREE.TorusGeometry(0.66, 0.24, 16, 32)
];
const material = new THREE.MeshStandardMaterial({
  color: 0x6ee7d1,
  roughness: 0.45
});
const meshes = geometries.map((geometry, index) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.x = (index - 1) * 2.15;
  const wireframe = new THREE.LineSegments(
    new THREE.WireframeGeometry(geometry),
    new THREE.LineBasicMaterial({
      color: 0x17394a, transparent: true, opacity: 0.35
    })
  );
  mesh.add(wireframe);
  scene.add(mesh);
  return mesh;
});

onFrame(({ delta }) => {
  meshes.forEach(mesh => {
    mesh.rotation.x += delta * 0.15;
    mesh.rotation.y += delta * 0.3;
  });
});`,
      "0, 2.1, 9.5"
    )
  },
  {
    id: "material",
    title: "材质",
    englishTitle: "Material",
    group: "构建物体",
    description: "材质决定颜色、光泽和表面质感。Basic 不受光照影响，Standard 可模拟粗糙度与金属度。",
    hint: "修改 Standard 材质的 roughness 和 metalness，比较三个球体的表面反应。",
    code: createCode(
      `// 从左到右：基础材质、标准材质、法线材质
const materials = [
  new THREE.MeshBasicMaterial({ color: 0x6ee7d1 }),
  new THREE.MeshStandardMaterial({
    color: 0x6ee7d1, roughness: 0.25, metalness: 0.35
  }),
  new THREE.MeshNormalMaterial()
];
const geometry = new THREE.SphereGeometry(0.88, 48, 32);
materials.forEach((material, index) => {
  const sphere = new THREE.Mesh(geometry, material);
  sphere.position.x = (index - 1) * 2.2;
  scene.add(sphere);

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.05, 0.16, 48),
    new THREE.MeshStandardMaterial({ color: 0x29394e })
  );
  pedestal.position.set(sphere.position.x, -1.06, 0);
  scene.add(pedestal);
});`,
      "0, 2, 10"
    )
  },
  {
    id: "mesh",
    title: "网格与变换",
    englishTitle: "Mesh & Transform",
    group: "构建物体",
    description: "Mesh 是可渲染的物体。position、rotation 和 scale 分别控制它的位置、旋转与缩放。",
    hint: "修改 mesh.scale.set(1, 1.6, 1) 的三个数值，观察沿不同坐标轴的缩放。",
    code: createCode(`const geometry = new THREE.BoxGeometry(1.4, 1.4, 1.4);
const mesh = new THREE.Mesh(
  geometry,
  new THREE.MeshStandardMaterial({ color: 0xa78bfa, roughness: 0.35 })
);

// position 的单位是场景单位，rotation 的单位是弧度
mesh.position.set(0, 0.3, 0);
mesh.rotation.set(0.2, Math.PI / 4, 0.15);
mesh.scale.set(1, 1.6, 1);
scene.add(mesh);

// 线框保留原始形状，便于比较变换前后
const original = new THREE.LineSegments(
  new THREE.EdgesGeometry(geometry),
  new THREE.LineBasicMaterial({ color: 0x64748b })
);
original.position.x = -2.1;
scene.add(original);

const axes = new THREE.AxesHelper(2);
mesh.add(axes); // 子物体跟随父物体一起变换
const grid = new THREE.GridHelper(10, 20, 0x415875, 0x223047);
grid.position.y = -1.3;
scene.add(grid);`)
  },
  {
    id: "lighting",
    title: "光照与阴影",
    englishTitle: "Light & Shadow",
    group: "光照与表面",
    description: "光源赋予物体明暗。生成阴影需要同时启用渲染器阴影、光源投影和物体的投射或接收阴影。",
    hint: "改变 light.position 的位置，观察阴影方向；试着关闭 sphere.castShadow。",
    code: createCode(
      `// 阴影需要渲染器、光源和物体共同开启
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

scene.add(new THREE.HemisphereLight(0xc6e7ff, 0x26324a, 1.2));
const light = new THREE.DirectionalLight(0xffe7cd, 4);
light.position.set(3, 5, 2);
light.castShadow = true;
light.shadow.mapSize.set(1024, 1024);
light.shadow.camera.left = -5;
light.shadow.camera.right = 5;
light.shadow.camera.top = 5;
light.shadow.camera.bottom = -5;
light.shadow.normalBias = 0.03;
scene.add(light);

const sphere = new THREE.Mesh(
  new THREE.SphereGeometry(0.85, 48, 32),
  new THREE.MeshStandardMaterial({ color: 0xfbba74, roughness: 0.35 })
);
sphere.position.y = 0.4;
sphere.castShadow = true;
scene.add(sphere);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(12, 12),
  new THREE.MeshStandardMaterial({ color: 0x36495f, roughness: 0.9 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1;
floor.receiveShadow = true;
scene.add(floor);

onFrame(({ time }) => {
  sphere.position.y = 0.4 + Math.sin(time * 1.5) * 0.3;
});`,
      "4, 3, 6",
      false
    )
  },
  {
    id: "texture",
    title: "纹理与 UV",
    englishTitle: "Texture & UV",
    group: "光照与表面",
    description: "纹理通过 UV 坐标贴到表面。CanvasTexture 可以直接把本地画布变成纹理，无需加载图片。",
    hint: "修改 texture.repeat.set(2, 1)，或者改变棋盘格颜色，观察纹理重复与贴图方式。",
    code: createCode(`// 在二维 Canvas 上绘制棋盘格，作为三维物体的贴图
const canvas = document.createElement("canvas");
canvas.width = canvas.height = 256;
const context = canvas.getContext("2d");
for (let y = 0; y < 8; y++) {
  for (let x = 0; x < 8; x++) {
    context.fillStyle = (x + y) % 2 ? "#1e3a5f" : "#6ee7d1";
    context.fillRect(x * 32, y * 32, 32, 32);
  }
}

const texture = new THREE.CanvasTexture(canvas);
texture.colorSpace = THREE.SRGBColorSpace;
texture.wrapS = THREE.RepeatWrapping;
texture.wrapT = THREE.RepeatWrapping;
texture.repeat.set(2, 1);

const sphere = new THREE.Mesh(
  new THREE.SphereGeometry(1.3, 64, 32),
  new THREE.MeshStandardMaterial({ map: texture, roughness: 0.45 })
);
scene.add(sphere);

onFrame(({ delta }) => {
  sphere.rotation.y += delta * 0.35;
});`)
  },
  {
    id: "group",
    title: "分组与层级",
    englishTitle: "Group & Hierarchy",
    group: "动画与交互",
    description: "Group 让多个物体共享变换。子物体的位置相对于父级，适合构建太阳系、机械臂等层级结构。",
    hint: "修改 orbit.rotation.y 的速度，以及 planet.position.x 的距离，观察公转与自转。",
    code: createCode(`const sun = new THREE.Mesh(
  new THREE.SphereGeometry(0.65, 32, 24),
  new THREE.MeshBasicMaterial({ color: 0xfbba74 })
);
scene.add(sun);

// 行星加入公转分组，月亮再加入行星的子分组
const orbit = new THREE.Group();
scene.add(orbit);
const planet = new THREE.Mesh(
  new THREE.SphereGeometry(0.35, 32, 24),
  new THREE.MeshStandardMaterial({ color: 0x60a5fa })
);
planet.position.x = 2;
orbit.add(planet);

const moonOrbit = new THREE.Group();
planet.add(moonOrbit);
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(0.12, 24, 16),
  new THREE.MeshStandardMaterial({ color: 0xe2e8f0 })
);
moon.position.x = 0.65;
moonOrbit.add(moon);

const track = new THREE.Mesh(
  new THREE.TorusGeometry(2, 0.012, 8, 100),
  new THREE.MeshBasicMaterial({ color: 0x425b7c })
);
track.rotation.x = Math.PI / 2;
scene.add(track);

onFrame(({ delta }) => {
  orbit.rotation.y += delta * 0.4;
  moonOrbit.rotation.y += delta * 1.8;
});`)
  },
  {
    id: "animation",
    title: "逐帧动画",
    englishTitle: "Animation Loop",
    group: "动画与交互",
    description: "每一帧更新物体的属性即可生成动画。使用秒为单位的时间与帧间隔，让动画速度不依赖设备帧率。",
    hint: "调整 speed、amplitude 和 rotationSpeed，组合出不同的悬浮与旋转节奏。",
    code: createCode(`const speed = 1.5;
const amplitude = 0.55;
const rotationSpeed = 0.5;

const mesh = new THREE.Mesh(
  new THREE.IcosahedronGeometry(1, 0),
  new THREE.MeshStandardMaterial({
    color: 0xa78bfa, roughness: 0.25, metalness: 0.2,
    flatShading: true
  })
);
scene.add(mesh);

const ring = new THREE.Mesh(
  new THREE.TorusGeometry(1.6, 0.02, 8, 100),
  new THREE.MeshBasicMaterial({ color: 0x6ee7d1 })
);
ring.rotation.x = Math.PI / 2;
ring.position.y = -1.5;
scene.add(ring);

// time 为累计动画时间；delta 为距离上一帧的秒数
onFrame(({ time, delta }) => {
  mesh.position.y = Math.sin(time * speed) * amplitude;
  mesh.rotation.y += delta * rotationSpeed;
  mesh.rotation.z = Math.sin(time * 0.6) * 0.2;
  ring.scale.setScalar(1 + Math.sin(time * speed) * 0.08);
});`)
  },
  {
    id: "particles",
    title: "缓冲几何体与粒子",
    englishTitle: "BufferGeometry & Points",
    group: "动画与交互",
    description: "BufferGeometry 使用数组存储顶点属性。配合 Points，可高效绘制由大量顶点组成的粒子系统。",
    hint: "修改 count 或 PointsMaterial 的 size，也可以调整螺旋的圈数与半径。",
    code: createCode(
      `const count = 2400;
const positions = new Float32Array(count * 3);
const colors = new Float32Array(count * 3);
const color = new THREE.Color();

for (let i = 0; i < count; i++) {
  const progress = i / count;
  const angle = progress * Math.PI * 18;
  const radius = 0.5 + progress * 2;
  // 每个顶点存储 x、y、z 三个分量
  positions[i * 3] = Math.cos(angle) * radius;
  positions[i * 3 + 1] = (progress - 0.5) * 3;
  positions[i * 3 + 2] = Math.sin(angle) * radius;
  color.setHSL(0.45 + progress * 0.3, 0.85, 0.65);
  color.toArray(colors, i * 3);
}

const geometry = new THREE.BufferGeometry();
geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

const particles = new THREE.Points(
  geometry,
  new THREE.PointsMaterial({
    size: 0.045,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
scene.add(particles);

onFrame(({ delta }) => {
  particles.rotation.y += delta * 0.2;
});`,
      "5, 3, 7",
      false
    )
  },
  {
    id: "raycaster",
    title: "射线拾取",
    englishTitle: "Raycaster",
    group: "动画与交互",
    description: "Raycaster 从相机向指针位置发射射线，计算与哪些物体相交，将二维指针映射到三维场景。",
    hint: "将鼠标移到预览中的物体上使它高亮，点击可切换线框模式。",
    code: createCode(
      `const colors = [0x6ee7d1, 0x60a5fa, 0xa78bfa, 0xfbba74, 0xf472b6, 0x38bdf8];
const objects = colors.map((color, index) => {
  const mesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.62, 1),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35 })
  );
  mesh.position.set((index % 3 - 1) * 1.9, index < 3 ? 1 : -1, 0);
  scene.add(mesh);
  return mesh;
});

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(99, 99);
let hovered = null;

function updatePointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  // 从画布像素坐标转换到 [-1, 1] 的归一化设备坐标
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}
renderer.domElement.addEventListener("pointermove", updatePointer);
renderer.domElement.addEventListener("pointerleave", () => pointer.set(99, 99));
renderer.domElement.addEventListener("pointerdown", event => {
  updatePointer(event);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(objects)[0];
  if (hit) hit.object.material.wireframe = !hit.object.material.wireframe;
});

onFrame(({ delta }) => {
  objects.forEach(object => { object.rotation.y += delta * 0.3; });
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(objects)[0];
  if (hovered) hovered.material.emissive.setHex(0x000000);
  hovered = hit ? hit.object : null;
  if (hovered) hovered.material.emissive.setHex(0x245a64);
  renderer.domElement.style.cursor = hovered ? "pointer" : "default";
});`,
      "0, 0, 9"
    )
  }
];
