import * as THREE from 'three';
import {
  DynamicDisplay,
  PBRMaterialSet,
  createDynamicDisplay,
  createGaugeDialTexture,
  createOceanBackdropTexture,
  createPBRMaterials,
  createSoftParticleTexture,
  createStencilSignTexture,
  drawCameraMonitor,
  drawCRTMonitor,
  drawPodStatusScreen,
  drawUVStencil,
  drawWallClock,
} from './textures';

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  enabled: boolean;
}

export interface PressurePadRef {
  id: string;
  x: number;
  z: number;
  radius: number;
  ringMat: THREE.MeshStandardMaterial;
  plateMesh: THREE.Mesh;
}

export interface StationWorld {
  root: THREE.Group;
  materials: PBRMaterialSet;
  colliders: BoxCollider[];
  bulkheadCollider: BoxCollider;
  podDoorCollider: BoxCollider;
  interactables: THREE.Object3D[];

  // Animated doors & props
  bulkheadLeft: THREE.Mesh;
  bulkheadRight: THREE.Mesh;
  podDoorLeft: THREE.Mesh;
  podDoorRight: THREE.Mesh;
  leverBHandle: THREE.Group;
  breakerHandle: THREE.Group;
  coolantWheel: THREE.Group;
  escapePodGroup: THREE.Group;

  // Pressure pads
  plateA: PressurePadRef;
  shutterPad: PressurePadRef;
  clampPad: PressurePadRef;

  // Conduit indicator materials
  conduitPlateA: THREE.MeshStandardMaterial;
  conduitLeverB: THREE.MeshStandardMaterial;
  conduitShutter: THREE.MeshStandardMaterial;
  conduitBreaker: THREE.MeshStandardMaterial;
  conduitCoolant: THREE.MeshStandardMaterial;
  conduitKeypad: THREE.MeshStandardMaterial;
  conduitClamp: THREE.MeshStandardMaterial;

  // Dynamic screens & UV stencil
  wallClockDisp: DynamicDisplay;
  crtDisp: DynamicDisplay;
  camDisp: DynamicDisplay;
  podDisp: DynamicDisplay;
  uvPlaneMat: THREE.MeshBasicMaterial;
  uvLight: THREE.PointLight;

  // Lighting & atmosphere
  airlockLight: THREE.PointLight;
  controlMainLight: THREE.PointLight;
  controlAccentLight: THREE.PointLight;
  emergencyStrobes: THREE.PointLight[];
  podLight: THREE.PointLight;
  dustPoints: THREE.Points;
  abyssParticles: THREE.Points;
  beaconLights: THREE.Mesh[];

  // Helpers
  setConduitGlow: (mat: THREE.MeshStandardMaterial, active: boolean, hex?: number) => void;
  dispose: () => void;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = false,
  receiveShadow = true
) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

function makePad(
  parent: THREE.Object3D,
  id: string,
  x: number,
  z: number,
  radius: number,
  labelColor: number
): PressurePadRef {
  // Grounded bolted industrial floor scale pad (no neon torus rings!)
  const s = radius * 1.85;
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x262c32, metalness: 0.75, roughness: 0.48 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(s + 0.28, 0.045, s + 0.28), frameMat);
  base.position.set(x, 0.022, z);
  base.receiveShadow = true;
  parent.add(base);

  // Four corner anchor bolts + diagonal steel bumpers
  const boltGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.07, 8);
  const boltMat = new THREE.MeshStandardMaterial({ color: 0x626b75, metalness: 0.85, roughness: 0.35 });
  for (const bx of [-1, 1]) {
    for (const bz of [-1, 1]) {
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.set(x + bx * (s / 2 + 0.07), 0.035, z + bz * (s / 2 + 0.07));
      parent.add(bolt);
    }
  }

  // Recessed diamond-plate platform
  const plateMesh = new THREE.Mesh(
    new THREE.BoxGeometry(s, 0.055, s),
    new THREE.MeshStandardMaterial({ color: 0x464f58, metalness: 0.65, roughness: 0.42 })
  );
  plateMesh.position.set(x, 0.045, z);
  plateMesh.receiveShadow = true;
  parent.add(plateMesh);

  // Painted industrial border accent + recessed narrow status LED strip
  const ringMat = new THREE.MeshStandardMaterial({
    color: labelColor,
    emissive: labelColor,
    emissiveIntensity: 0.38,
    roughness: 0.42,
    metalness: 0.3,
  });
  const stripA = new THREE.Mesh(new THREE.BoxGeometry(s + 0.06, 0.025, 0.06), ringMat);
  stripA.position.set(x, 0.056, z + s / 2 + 0.04);
  const stripB = new THREE.Mesh(new THREE.BoxGeometry(s + 0.06, 0.025, 0.06), ringMat);
  stripB.position.set(x, 0.056, z - s / 2 - 0.04);
  const stripC = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, s + 0.06), ringMat);
  stripC.position.set(x + s / 2 + 0.04, 0.056, z);
  const stripD = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, s + 0.06), ringMat);
  stripD.position.set(x - s / 2 - 0.04, 0.056, z);
  parent.add(stripA, stripB, stripC, stripD);

  return { id, x, z, radius, ringMat, plateMesh };
}

function addHullArch(parent: THREE.Object3D, width: number, height: number, z: number, mat: THREE.Material) {
  // Heavy angled gusset rib arching across the room to break up flat "box" geometry
  const colW = 0.34;
  const colD = 0.42;
  addBox(parent, colW, height, colD, -width / 2 + 0.16, height / 2, z, mat, true, true);
  addBox(parent, colW, height, colD, width / 2 - 0.16, height / 2, z, mat, true, true);
  addBox(parent, width, 0.32, colD, 0, height - 0.16, z, mat, false, true);

  // Diagonal upper corner gussets
  const gusGeo = new THREE.BoxGeometry(1.15, 0.28, colD - 0.04);
  const gl = new THREE.Mesh(gusGeo, mat);
  gl.position.set(-width / 2 + 0.56, height - 0.56, z);
  gl.rotation.z = Math.PI / 4;
  parent.add(gl);

  const gr = new THREE.Mesh(gusGeo, mat);
  gr.position.set(width / 2 - 0.56, height - 0.56, z);
  gr.rotation.z = -Math.PI / 4;
  parent.add(gr);
}

function addPipeBundle(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z1: number,
  z2: number,
  mat: THREE.Material,
  accentMat: THREE.Material
) {
  const len = Math.abs(z2 - z1);
  const cz = (z1 + z2) / 2;
  const offsets: Array<[number, number, THREE.Material]> = [
    [0, 0.085, mat],
    [0.24, 0.055, accentMat],
    [-0.18, 0.045, mat],
  ];
  for (const [dy, rad, pm] of offsets) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 12), pm);
    p.rotation.x = Math.PI / 2;
    p.position.set(x, y + dy, cz);
    parent.add(p);
  }
  // Flanged pipe collar brackets
  const step = 2.6;
  for (let z = Math.min(z1, z2) + 1.0; z < Math.max(z1, z2); z += step) {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.54, 0.14), mat);
    collar.position.set(x, y + 0.04, z);
    parent.add(collar);
  }
}

function addWallSign(
  parent: THREE.Object3D,
  title: string,
  subtitle: string,
  x: number,
  y: number,
  z: number,
  rotY: number,
  w = 1.45,
  h = 0.46,
  accent = '#d49a2a'
) {
  const tex = createStencilSignTexture(title, subtitle, accent);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.58, metalness: 0.25 })
  );
  sign.position.set(x, y, z);
  sign.rotation.y = rotY;
  parent.add(sign);
  return tex;
}

function addGaugeCluster(parent: THREE.Object3D, dialTex: THREE.Texture, x: number, y: number, z: number, rotY: number) {
  const cluster = new THREE.Group();
  cluster.position.set(x, y, z);
  cluster.rotation.y = rotY;
  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.36, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x2a3138, metalness: 0.72, roughness: 0.5 })
  );
  cluster.add(backing);
  for (const gx of [-0.22, 0, 0.22]) {
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.06, 18),
      new THREE.MeshStandardMaterial({ color: 0x1c2024, metalness: 0.8, roughness: 0.35 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(gx, 0.02, 0.045);
    cluster.add(rim);

    const dial = new THREE.Mesh(
      new THREE.CircleGeometry(0.082, 18),
      new THREE.MeshBasicMaterial({ map: dialTex })
    );
    dial.position.set(gx, 0.02, 0.078);
    cluster.add(dial);
  }
  parent.add(cluster);
}

function makeConduitLine(
  parent: THREE.Object3D,
  points: Array<[number, number]>,
  mat: THREE.MeshStandardMaterial
) {
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, z1] = points[i];
    const [x2, z2] = points[i + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, len + 0.08), mat);
    bar.position.set((x1 + x2) / 2, 0.018, (z1 + z2) / 2);
    bar.rotation.y = Math.atan2(dx, dz);
    parent.add(bar);
  }
}

function makeWallLever(
  parent: THREE.Object3D,
  interactables: THREE.Object3D[],
  interactId: string,
  x: number,
  y: number,
  z: number,
  rotY: number,
  accentHex: number
): THREE.Group {
  const mount = new THREE.Group();
  mount.position.set(x, y, z);
  mount.rotation.y = rotY;

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.72, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x202730, metalness: 0.8, roughness: 0.4 })
  );
  box.castShadow = true;
  box.userData.interactId = interactId;
  mount.add(box);
  interactables.push(box);

  const glowBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.06, 0.06),
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.6,
    })
  );
  glowBar.position.set(0, 0.25, 0.11);
  mount.add(glowBar);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(0, -0.05, 0.12);
  leverPivot.rotation.x = -0.55; // upward default
  const arm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.48, 12),
    new THREE.MeshStandardMaterial({ color: 0xbac7d6, metalness: 0.9, roughness: 0.2 })
  );
  arm.position.set(0, 0.24, 0.1);
  arm.rotation.x = 0.35;
  arm.userData.interactId = interactId;
  leverPivot.add(arm);
  interactables.push(arm);

  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.4, roughness: 0.4 })
  );
  grip.rotation.z = Math.PI / 2;
  grip.position.set(0, 0.44, 0.18);
  grip.userData.interactId = interactId;
  leverPivot.add(grip);
  interactables.push(grip);

  mount.add(leverPivot);
  parent.add(mount);
  return leverPivot;
}

function makeLightShaft(x: number, y: number, z: number, height: number, color: number, opacity = 0.1) {
  const geo = new THREE.CylinderGeometry(0.45, 2.35, height, 28, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        // Soft radial Fresnel falloff eliminates hard straight cone edges completely!
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 2.2);
        // Smooth top-to-bottom fade so there is zero cutout ring on the floor
        float vert = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        float alpha = edge * vert * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const shaft = new THREE.Mesh(geo, mat);
  shaft.position.set(x, y - height / 2, z);
  return shaft;
}

function makeCeilingFixture(parent: THREE.Object3D, x: number, y: number, z: number, len = 2.6, color = 0xdff6ff) {
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.1, len + 0.14),
    new THREE.MeshStandardMaterial({ color: 0x26313f, metalness: 0.7, roughness: 0.4 })
  );
  housing.position.set(x, y, z);
  parent.add(housing);

  const tube = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.06, len),
    new THREE.MeshBasicMaterial({ color })
  );
  tube.position.set(x, y - 0.05, z);
  parent.add(tube);
}

function makeParticles(
  count: number,
  bounds: [number, number, number],
  center: [number, number, number],
  size: number,
  color: number,
  opacity: number,
  map: THREE.Texture
) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = center[0] + (Math.random() - 0.5) * bounds[0];
    pos[i * 3 + 1] = center[1] + (Math.random() - 0.5) * bounds[1];
    pos[i * 3 + 2] = center[2] + (Math.random() - 0.5) * bounds[2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    map,
    transparent: true,
    opacity,
    alphaTest: 0.01,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geo, mat);
}

export function buildStationWorld(digit1: string, digit2: string, digit3: string): StationWorld {
  const root = new THREE.Group();
  const materials = createPBRMaterials();
  const particleTex = createSoftParticleTexture();
  const oceanTex = createOceanBackdropTexture();
  const gaugeTex = createGaugeDialTexture();
  const disposableTextures: THREE.Texture[] = [particleTex, oceanTex, gaugeTex];
  const pipeRustMat = new THREE.MeshStandardMaterial({ color: 0x6c4c3a, metalness: 0.55, roughness: 0.62 });
  const colliders: BoxCollider[] = [];
  const interactables: THREE.Object3D[] = [];

  const registerWallCollider = (id: string, x: number, z: number, w: number, d: number, enabled = true): BoxCollider => {
    const c = { id, minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, enabled };
    colliders.push(c);
    return c;
  };

  // =========================================================================
  // ZONE 1: AIRLOCK ENTRY (x: -5..5, z: 3..12, h: 4.0)
  // =========================================================================
  addBox(root, 10.4, 0.2, 9.4, 0, -0.1, 7.5, materials.gratedFloor, false, true);
  addBox(root, 10.4, 0.2, 9.4, 0, 4.1, 7.5, materials.darkHull);
  // Back wall
  addBox(root, 10.4, 4.2, 0.3, 0, 2.0, 12.15, materials.titaniumWall);
  registerWallCollider('airlock_back', 0, 12.15, 10.6, 0.4);
  // Right wall
  addBox(root, 0.3, 4.2, 9.4, 5.15, 2.0, 7.5, materials.titaniumWall);
  registerWallCollider('airlock_right', 5.15, 7.5, 0.4, 9.6);
  // Left wall with thick deep-ocean reinforced viewport window
  addBox(root, 0.35, 1.0, 9.4, -5.15, 0.5, 7.5, materials.darkHull);
  addBox(root, 0.35, 0.9, 9.4, -5.15, 3.65, 7.5, materials.darkHull);
  addBox(root, 0.35, 2.4, 1.2, -5.15, 2.1, 3.6, materials.darkHull);
  addBox(root, 0.35, 2.4, 1.2, -5.15, 2.1, 11.4, materials.darkHull);
  // Steel window mullions
  addBox(root, 0.22, 2.4, 0.14, -5.05, 2.1, 6.2, materials.darkHull);
  addBox(root, 0.22, 2.4, 0.14, -5.05, 2.1, 8.8, materials.darkHull);
  // Glass pane
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 2.4), materials.reinforcedGlass);
  glassPane.position.set(-5.0, 2.1, 7.5);
  glassPane.rotation.y = Math.PI / 2;
  root.add(glassPane);
  registerWallCollider('airlock_left', -5.15, 7.5, 0.4, 9.6);

  // Exterior ocean abyss backdrop with volumetric surface light shafts + beacon towers
  const abyssBackdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 14),
    new THREE.MeshBasicMaterial({ map: oceanTex, side: THREE.DoubleSide })
  );
  abyssBackdrop.position.set(-14.0, 2.0, 6.2);
  abyssBackdrop.rotation.y = Math.PI / 2;
  root.add(abyssBackdrop);

  const beaconLights: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const towerZ = 4.2 + i * 3.4;
    addBox(root, 0.55, 8.0, 0.55, -10.2 - i * 1.0, 1.0, towerZ, materials.darkHull);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 12),
      new THREE.MeshBasicMaterial({ color: i === 1 ? 0xffa842 : 0x38d8ff, transparent: true, opacity: 0.9 })
    );
    bulb.position.set(-9.8 - i * 1.0, 2.5 + (i % 2) * 0.65, towerZ);
    root.add(bulb);
    beaconLights.push(bulb);
  }
  const abyssParticles = makeParticles(240, [8, 7, 14], [-8.8, 2.2, 6.5], 0.16, 0x6cd8ff, 0.55, particleTex);
  root.add(abyssParticles);

  // Subtle cyan ocean bounce light spilling right through the viewport onto the wet grating!
  const oceanBounce = new THREE.PointLight(0x28b8ee, 10.5, 13, 1.4);
  oceanBounce.position.set(-4.0, 2.1, 7.2);
  root.add(oceanBounce);

  // Warm wall-washer highlighting Lever B & right wall panels
  const leverWash = new THREE.PointLight(0xffa84a, 8.0, 9.5, 1.5);
  leverWash.position.set(3.8, 2.2, 5.4);
  root.add(leverWash);

  // Hazard trim along floor edges
  addBox(root, 0.4, 0.04, 9.0, 4.75, 0.02, 7.5, materials.hazardTrim);
  addBox(root, 0.4, 0.04, 9.0, -4.75, 0.02, 7.5, materials.hazardTrim);

  // Heavy structural pressure-hull ribs, angled gussets & industrial pipe bundles
  for (const rz of [4.6, 7.5, 10.4]) {
    addHullArch(root, 10.1, 4.0, rz, materials.darkHull);
  }
  addPipeBundle(root, 4.84, 3.05, 3.2, 11.8, materials.darkHull, pipeRustMat);
  addPipeBundle(root, 4.84, 0.72, 3.2, 11.8, materials.podMetal, pipeRustMat);

  // Handrail stanchions along the deep-sea ocean viewport
  const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa2a8, metalness: 0.72, roughness: 0.42 });
  const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 6.9, 10), railMat);
  topRail.rotation.x = Math.PI / 2;
  topRail.position.set(-4.52, 1.02, 7.5);
  root.add(topRail);
  for (const sz of [4.3, 6.2, 8.8, 10.7]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.04, 10), railMat);
    post.position.set(-4.52, 0.52, sz);
    root.add(post);
  }

  // Oxygen tank rack on Airlock right corner + gauge manifold beside Lever B
  for (let i = 0; i < 3; i++) {
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 1.28, 14),
      new THREE.MeshStandardMaterial({ color: i === 1 ? 0x8f5b28 : 0x3b4d56, metalness: 0.52, roughness: 0.48 })
    );
    cyl.position.set(4.56, 0.64, 8.5 + i * 0.4);
    cyl.castShadow = true;
    root.add(cyl);
  }
  addGaugeCluster(root, gaugeTex, 4.92, 1.98, 6.45, -Math.PI / 2);

  // Stenciled naval bulkhead signage decals
  disposableTextures.push(
    addWallSign(root, 'PAD A · WEIGHT SENSOR', 'STAND 15s -> REWIND [R]', -2.75, 1.38, 3.24, 0, 1.55, 0.46, '#6ea8bc'),
    addWallSign(root, 'LEVER B · MANUAL LATCH', 'PAIR WITH PAD A TO OPEN', 2.75, 1.38, 3.24, 0, 1.55, 0.46, '#c29552'),
    addWallSign(root, 'LEVER B', 'HOLD / LATCH [E]', 4.92, 2.08, 5.4, -Math.PI / 2, 1.05, 0.34, '#c29552')
  );

  // Bulkhead Wall & Sliding Hydraulic Blast Door at z = 3
  addBox(root, 3.7, 4.2, 0.42, -3.2, 2.1, 3.0, materials.titaniumWall, true, true);
  addBox(root, 3.7, 4.2, 0.42, 3.2, 2.1, 3.0, materials.titaniumWall, true, true);
  addBox(root, 2.8, 1.35, 0.46, 0, 3.5, 3.0, materials.darkHull, true, true);
  addBox(root, 2.8, 0.14, 0.55, 0, 2.82, 3.0, materials.hazardTrim);
  registerWallCollider('bulkhead_left_wall', -3.2, 3.0, 3.7, 0.52);
  registerWallCollider('bulkhead_right_wall', 3.2, 3.0, 3.7, 0.52);

  const bulkheadLeft = addBox(root, 1.38, 2.8, 0.24, -0.69, 1.4, 3.0, materials.darkHull, true, true);
  const bulkheadRight = addBox(root, 1.38, 2.8, 0.24, 0.69, 1.4, 3.0, materials.darkHull, true, true);
  addBox(bulkheadLeft, 0.16, 2.6, 0.27, 0.58, 0, 0, materials.hazardTrim);
  addBox(bulkheadRight, 0.16, 2.6, 0.27, -0.58, 0, 0, materials.hazardTrim);
  const bulkheadCollider = registerWallCollider('bulkhead_door', 0, 3.0, 2.8, 0.44, true);

  // Physical LED 60.0s Wall Clock above bulkhead
  const wallClockDisp = createDynamicDisplay(512, 256);
  drawWallClock(wallClockDisp, 60.0, false);
  const clockScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 1.05),
    new THREE.MeshBasicMaterial({ map: wallClockDisp.texture })
  );
  clockScreen.position.set(0, 3.45, 3.26);
  root.add(clockScreen);
  addBox(root, 2.46, 1.2, 0.12, 0, 3.45, 3.19, materials.rubberCable);

  // Airlock Interactables: Plate A + Lever B (muted naval colors)
  const plateA = makePad(root, 'plate_a', -2.6, 6.2, 0.85, 0x6ea8bc);
  const leverBHandle = makeWallLever(root, interactables, 'lever_b', 4.88, 1.42, 5.4, -Math.PI / 2, 0xc29552);

  // Diegetic floor conduits
  const makeConduitMat = () =>
    new THREE.MeshStandardMaterial({ color: 0x263240, emissive: 0x16222c, emissiveIntensity: 0.4, roughness: 0.35 });
  const conduitPlateA = makeConduitMat();
  const conduitLeverB = makeConduitMat();
  makeConduitLine(root, [[-2.6, 6.2], [-2.6, 4.1], [-0.9, 4.1], [-0.9, 3.15]], conduitPlateA);
  makeConduitLine(root, [[4.65, 5.4], [2.4, 5.4], [2.4, 4.1], [0.9, 4.1], [0.9, 3.15]], conduitLeverB);

  // =========================================================================
  // ZONE 2: MAIN CONTROL BAY (x: -7.5..7.5, z: -8..3, h: 4.6)
  // =========================================================================
  addBox(root, 15.4, 0.2, 11.4, 0, -0.1, -2.5, materials.gratedFloor, false, true);
  addBox(root, 15.4, 0.2, 11.4, 0, 4.7, -2.5, materials.darkHull);
  // Side walls & connector shoulders
  addBox(root, 0.35, 4.8, 11.4, -7.65, 2.3, -2.5, materials.titaniumWall);
  addBox(root, 0.35, 4.8, 11.4, 7.65, 2.3, -2.5, materials.titaniumWall);
  addBox(root, 2.8, 4.8, 0.35, -6.3, 2.3, 3.0, materials.titaniumWall);
  addBox(root, 2.8, 4.8, 0.35, 6.3, 2.3, 3.0, materials.titaniumWall);
  registerWallCollider('ctrl_left', -7.65, -2.5, 0.45, 11.6);
  registerWallCollider('ctrl_right', 7.65, -2.5, 0.45, 11.6);
  registerWallCollider('ctrl_back_l', -6.3, 3.0, 2.9, 0.5);
  registerWallCollider('ctrl_back_r', 6.3, 3.0, 2.9, 0.5);

  // Structural pressure-hull ribs & pipework in Control Bay
  for (const rz of [0.8, -2.5, -5.8]) {
    addHullArch(root, 15.1, 4.6, rz, materials.darkHull);
  }
  addPipeBundle(root, -7.36, 3.25, -7.8, 2.8, materials.darkHull, pipeRustMat);
  addPipeBundle(root, 7.36, 3.25, -7.8, 2.8, materials.darkHull, pipeRustMat);
  addGaugeCluster(root, gaugeTex, 7.42, 2.15, -5.2, -Math.PI / 2);
  addGaugeCluster(root, gaugeTex, -7.42, 2.15, -1.4, Math.PI / 2);
  disposableTextures.push(
    addWallSign(root, 'CRT ARCHIVE', 'DIGIT 1 · 0:15-0:35', 4.1, 2.38, -2.75, -0.35, 1.28, 0.38, '#6ea8bc'),
    addWallSign(root, 'CAM-03 LINK', 'DIGIT 3 · PULL BREAKER', -4.6, 2.72, -7.68, 0, 1.38, 0.4, '#68ab8e'),
    addWallSign(root, 'COOLANT VALVE', 'PRESSURIZE [E]', 7.42, 2.6, -5.2, -Math.PI / 2, 1.2, 0.36, '#6ea8bc')
  );

  // Front Control Bay wall at z = -8 with Escape Pod Iris Opening (x: -1.35..1.35)
  addBox(root, 6.3, 4.8, 0.42, -4.5, 2.4, -8.0, materials.titaniumWall, true, true);
  addBox(root, 6.3, 4.8, 0.42, 4.5, 2.4, -8.0, materials.titaniumWall, true, true);
  addBox(root, 2.8, 1.9, 0.46, 0, 3.85, -8.0, materials.darkHull, true, true);
  addBox(root, 2.8, 0.14, 0.55, 0, 2.86, -8.0, materials.hazardTrim);
  registerWallCollider('pod_wall_l', -4.5, -8.0, 6.3, 0.52);
  registerWallCollider('pod_wall_r', 4.5, -8.0, 6.3, 0.52);

  // Sliding Escape Pod Iris Doors
  const podDoorLeft = addBox(root, 1.38, 2.84, 0.28, -0.69, 1.42, -8.0, materials.podMetal, true, true);
  const podDoorRight = addBox(root, 1.38, 2.84, 0.28, 0.69, 1.42, -8.0, materials.podMetal, true, true);
  addBox(podDoorLeft, 0.18, 2.7, 0.32, 0.58, 0, 0, materials.hazardTrim);
  addBox(podDoorRight, 0.18, 2.7, 0.32, -0.58, 0, 0, materials.hazardTrim);
  const podDoorCollider = registerWallCollider('pod_door', 0, -8.0, 2.8, 0.48, true);

  // Pod Status Overhead Screen
  const podDisp = createDynamicDisplay(512, 256);
  drawPodStatusScreen(podDisp, false, false, false);
  const podScreenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.25),
    new THREE.MeshBasicMaterial({ map: podDisp.texture })
  );
  podScreenMesh.position.set(0, 3.68, -7.72);
  root.add(podScreenMesh);
  addBox(root, 2.76, 1.4, 0.12, 0, 3.68, -7.8, materials.rubberCable);

  // ---- CLUE 1: Shutter Pad + Time-Gated CRT Monitor (Digit 1) ----
  const shutterPad = makePad(root, 'shutter_pad', 5.2, 0.0, 0.82, 0x6ea8bc);
  addBox(root, 1.8, 1.05, 0.9, 4.1, 0.525, -2.8, materials.darkHull, true, true);
  registerWallCollider('crt_desk', 4.1, -2.8, 1.85, 0.95);
  const crtDisp = createDynamicDisplay(512, 256);
  drawCRTMonitor(crtDisp, false, false, 0, digit1);
  const crtFrame = addBox(root, 1.56, 0.88, 0.14, 4.1, 1.55, -2.65, materials.rubberCable);
  crtFrame.rotation.y = -0.35;
  const crtScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 0.72),
    new THREE.MeshBasicMaterial({ map: crtDisp.texture })
  );
  crtScreen.position.set(0, 0, 0.08);
  crtFrame.add(crtScreen);

  // ---- CLUE 2: Glass Observation Partition + UV Blackout Stencil (Digit 2) ----
  const uvFrame = new THREE.Group();
  uvFrame.position.set(-4.0, 1.85, -3.5);
  uvFrame.rotation.y = 0.45;
  addBox(uvFrame, 2.1, 0.12, 0.14, 0, 1.05, 0, materials.darkHull);
  addBox(uvFrame, 2.1, 0.12, 0.14, 0, -1.05, 0, materials.darkHull);
  addBox(uvFrame, 0.12, 2.2, 0.14, -1.05, 0, 0, materials.darkHull);
  addBox(uvFrame, 0.12, 2.2, 0.14, 1.05, 0, 0, materials.darkHull);
  const obsGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), materials.reinforcedGlass);
  uvFrame.add(obsGlass);

  const uvDisp = createDynamicDisplay(512, 256);
  drawUVStencil(uvDisp, digit2);
  const uvPlaneMat = new THREE.MeshBasicMaterial({
    map: uvDisp.texture,
    transparent: true,
    opacity: 0.02, // almost invisible under bright lights, revealed during blackout!
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const uvPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.92), uvPlaneMat);
  uvPlane.position.set(0, 0.05, 0.03);
  uvFrame.add(uvPlane);
  root.add(uvFrame);
  registerWallCollider('uv_partition', -4.0, -3.5, 1.6, 1.1);

  const uvLight = new THREE.PointLight(0xff3085, 0, 6.5, 2);
  uvLight.position.set(-3.6, 2.1, -2.5);
  root.add(uvLight);

  // ---- CLUE 3: Breaker Lever + CAM-03 Security Monitor (Digit 3) ----
  const breakerHandle = makeWallLever(root, interactables, 'breaker_lever', -7.36, 1.42, -1.4, Math.PI / 2, 0x38f29c);
  const camDisp = createDynamicDisplay(512, 256);
  drawCameraMonitor(camDisp, false, digit3);
  addBox(root, 2.1, 1.25, 0.16, -4.6, 1.85, -7.72, materials.rubberCable);
  const camScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.92, 1.02),
    new THREE.MeshBasicMaterial({ map: camDisp.texture })
  );
  camScreen.position.set(-4.6, 1.85, -7.62);
  root.add(camScreen);

  // ---- POD INTERLOCK 1: Coolant Valve (Right-back wall) ----
  const valveMount = new THREE.Group();
  valveMount.position.set(7.35, 1.42, -5.2);
  valveMount.rotation.y = -Math.PI / 2;
  const valvePipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.4, 16),
    materials.darkHull
  );
  valvePipe.rotation.x = Math.PI / 2;
  valveMount.add(valvePipe);
  const coolantWheel = new THREE.Group();
  coolantWheel.position.z = 0.24;
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x38e8ff,
    emissive: 0x106a80,
    emissiveIntensity: 0.7,
    metalness: 0.72,
    roughness: 0.28,
  });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.048, 12, 28), wheelMat);
  rim.userData.interactId = 'coolant_valve';
  coolantWheel.add(rim);
  interactables.push(rim);
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), wheelMat);
    spoke.rotation.z = (i * Math.PI) / 4;
    spoke.userData.interactId = 'coolant_valve';
    coolantWheel.add(spoke);
    interactables.push(spoke);
  }
  valveMount.add(coolantWheel);
  root.add(valveMount);

  // ---- POD INTERLOCK 2: Override Keypad (left of Escape Pod door) ----
  const keypadBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.56, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x1a222d, metalness: 0.7, roughness: 0.35 })
  );
  keypadBox.position.set(-2.05, 1.44, -7.72);
  keypadBox.userData.interactId = 'keypad_unlock';
  root.add(keypadBox);
  interactables.push(keypadBox);
  const keypadLed = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xffa93a })
  );
  keypadLed.position.set(-2.05, 1.56, -7.64);
  root.add(keypadLed);

  // ---- POD INTERLOCK 3: Hydraulic Clamp Pressure Pad ----
  const clampPad = makePad(root, 'clamp_pad', 2.8, -5.5, 0.85, 0x68ab8e);

  // Control bay floor conduits leading straight to Escape Pod!
  const conduitShutter = makeConduitMat();
  const conduitBreaker = makeConduitMat();
  const conduitCoolant = makeConduitMat();
  const conduitKeypad = makeConduitMat();
  const conduitClamp = makeConduitMat();

  makeConduitLine(root, [[5.2, 0.0], [5.2, -1.6], [4.1, -1.6], [4.1, -2.4]], conduitShutter);
  makeConduitLine(root, [[-7.0, -1.4], [-5.8, -1.4], [-5.8, -6.9], [-4.6, -6.9], [-4.6, -7.55]], conduitBreaker);
  makeConduitLine(root, [[7.0, -5.2], [5.8, -5.2], [5.8, -7.1], [1.2, -7.1], [1.2, -7.85]], conduitCoolant);
  makeConduitLine(root, [[-2.05, -7.55], [-0.95, -7.55], [-0.95, -7.85]], conduitKeypad);
  makeConduitLine(root, [[2.8, -5.5], [2.8, -7.1], [0.7, -7.1], [0.7, -7.85]], conduitClamp);

  // =========================================================================
  // ZONE 3: DEEP-SEA ESCAPE POD (x: -2.4..2.4, z: -13.2..-8.0, h: 3.6)
  // =========================================================================
  const escapePodGroup = new THREE.Group();
  escapePodGroup.position.set(0, 0, -10.6);
  addBox(escapePodGroup, 4.8, 0.2, 5.2, 0, -0.1, 0, materials.podMetal);
  addBox(escapePodGroup, 4.8, 0.2, 5.2, 0, 3.6, 0, materials.podMetal);
  addBox(escapePodGroup, 0.28, 3.8, 5.2, -2.35, 1.8, 0, materials.podMetal);
  addBox(escapePodGroup, 0.28, 3.8, 5.2, 2.35, 1.8, 0, materials.podMetal);
  // Panoramic front canopy ring
  addBox(escapePodGroup, 4.8, 1.0, 0.3, 0, 0.5, -2.5, materials.podMetal);
  addBox(escapePodGroup, 4.8, 0.8, 0.3, 0, 3.2, -2.5, materials.podMetal);
  const canopyGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.0), materials.reinforcedGlass);
  canopyGlass.position.set(0, 1.9, -2.45);
  escapePodGroup.add(canopyGlass);

  // Illuminated Launch Pedestal & Button
  addBox(escapePodGroup, 0.85, 0.95, 0.65, 0, 0.48, -0.65, materials.darkHull);
  const launchBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.25, 0.14, 24),
    new THREE.MeshStandardMaterial({
      color: 0x38f29c,
      emissive: 0x38f29c,
      emissiveIntensity: 1.8,
      roughness: 0.25,
    })
  );
  launchBtn.position.set(0, 1.02, -0.65);
  launchBtn.userData.interactId = 'launch_pod';
  escapePodGroup.add(launchBtn);
  interactables.push(launchBtn);

  const podLight = new THREE.PointLight(0xffe7c2, 3.4, 11, 1.6);
  podLight.position.set(0, 2.9, 0.2);
  escapePodGroup.add(podLight);
  root.add(escapePodGroup);

  registerWallCollider('pod_in_l', -2.35, -10.6, 0.4, 5.2);
  registerWallCollider('pod_in_r', 2.35, -10.6, 0.4, 5.2);
  registerWallCollider('pod_in_back', 0, -13.1, 5.0, 0.4);
  registerWallCollider('pod_pedestal', 0, -11.25, 0.9, 0.7);

  // =========================================================================
  // GROUNDED INDUSTRIAL LIGHTING (warm tungsten vs. steel-slate ocean light)
  // =========================================================================
  const hemi = new THREE.HemisphereLight(0x8fa8ba, 0x262c32, 1.25);
  root.add(hemi);

  const airlockLight = new THREE.PointLight(0xdce6ee, 14.0, 20, 1.45);
  airlockLight.position.set(0, 3.65, 7.6);
  airlockLight.castShadow = true;
  airlockLight.shadow.mapSize.set(1024, 1024);
  root.add(airlockLight);

  const controlMainLight = new THREE.PointLight(0xd6e1e8, 16.0, 26, 1.38);
  controlMainLight.position.set(0, 4.15, -2.5);
  controlMainLight.castShadow = true;
  controlMainLight.shadow.mapSize.set(1024, 1024);
  root.add(controlMainLight);

  const controlAccentLight = new THREE.PointLight(0xe6b47a, 8.0, 18, 1.5);
  controlAccentLight.position.set(4.5, 3.5, -4.5);
  root.add(controlAccentLight);

  // Physical overhead ceiling LED fixtures (restrained tungsten & neutral industrial white)
  makeCeilingFixture(root, 0, 3.92, 7.6, 2.8, 0xd8e2e8);
  makeCeilingFixture(root, 0, 4.52, -2.5, 3.6, 0xdce4ea);
  makeCeilingFixture(root, -4.2, 4.52, -2.5, 2.2, 0xcfdbe3);
  makeCeilingFixture(root, 4.2, 4.52, -2.5, 2.2, 0xe8cfb0);
  makeCeilingFixture(root, 0, 3.48, -10.5, 2.4, 0xf0dfc8);

  // Subtle Fresnel-feathered dust light shafts
  root.add(makeLightShaft(0, 3.88, 7.6, 3.8, 0xc4d8e4, 0.05));
  root.add(makeLightShaft(0, 4.46, -2.5, 4.3, 0xc8d8e2, 0.045));
  root.add(makeLightShaft(0, 3.42, -10.4, 3.3, 0xf0d8b6, 0.055));

  // Ceiling emergency warning strobes
  const emergencyStrobes: THREE.PointLight[] = [];
  for (const [sx, sy, sz] of [
    [0, 3.6, 5.0],
    [-4.2, 4.1, -1.2],
    [4.2, 4.1, -4.2],
  ] as Array<[number, number, number]>) {
    const strobe = new THREE.PointLight(0xff2c2c, 0, 15, 1.5);
    strobe.position.set(sx, sy, sz);
    root.add(strobe);
    emergencyStrobes.push(strobe);
  }

  // Suspended soft circular bokeh dust motes across the station
  const dustPoints = makeParticles(240, [15, 4.4, 24], [0, 2.2, 0.2], 0.11, 0xcceeff, 0.34, particleTex);
  root.add(dustPoints);

  const setConduitGlow = (mat: THREE.MeshStandardMaterial, active: boolean, hex = 0x38e8ff) => {
    if (active) {
      mat.color.setHex(hex);
      mat.emissive.setHex(hex);
      mat.emissiveIntensity = 1.6;
    } else {
      mat.color.setHex(0x24303e);
      mat.emissive.setHex(0x101822);
      mat.emissiveIntensity = 0.25;
    }
  };

  const dispose = () => {
    wallClockDisp.texture.dispose();
    crtDisp.texture.dispose();
    camDisp.texture.dispose();
    podDisp.texture.dispose();
    disposableTextures.forEach((t) => t.dispose());
    pipeRustMat.dispose();
    Object.values(materials).forEach((m) => m.dispose());
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
  };

  return {
    root,
    materials,
    colliders,
    bulkheadCollider,
    podDoorCollider,
    interactables,
    bulkheadLeft,
    bulkheadRight,
    podDoorLeft,
    podDoorRight,
    leverBHandle,
    breakerHandle,
    coolantWheel,
    escapePodGroup,
    plateA,
    shutterPad,
    clampPad,
    conduitPlateA,
    conduitLeverB,
    conduitShutter,
    conduitBreaker,
    conduitCoolant,
    conduitKeypad,
    conduitClamp,
    wallClockDisp,
    crtDisp,
    camDisp,
    podDisp,
    uvPlaneMat,
    uvLight,
    airlockLight,
    controlMainLight,
    controlAccentLight,
    emergencyStrobes,
    podLight,
    dustPoints,
    abyssParticles,
    beaconLights,
    setConduitGlow,
    dispose,
  };
}
