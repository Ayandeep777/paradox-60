import * as THREE from 'three';
import { ECHO_PALETTE, EchoColorKey } from '../types';

export interface EchoRig {
  group: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  halo: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setActive: (visible: boolean) => void;
  updatePose: (
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    speed: number,
    elapsed: number,
    desync: number
  ) => void;
  dispose: () => void;
}

// Grounded, non-blinding translucent suit projection (NormalBlending — ZERO additive whiteout!)
function createHologramMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uDesync: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uDesync;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        float ndotv = max(0.0, dot(normalize(vNormalWorld), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 2.6);
        float scan = 0.9 + 0.1 * sin(vWorldPos.y * 55.0 - uTime * 5.0);
        vec3 baseTint = mix(uColor * 0.34, vec3(0.75, 0.22, 0.18), uDesync);
        vec3 rimTint = mix(uColor * 0.78, vec3(0.95, 0.28, 0.22), uDesync);
        vec3 col = mix(baseTint, rimTint, fresnel * 0.85) * scan;
        // Soft, crisp silhouette — never blows out bloom even on amber ECHO-02!
        float alpha = clamp(0.42 + fresnel * 0.36, 0.0, 0.78);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function createEchoRig(colorKey: EchoColorKey): EchoRig {
  const palette = ECHO_PALETTE[colorKey];
  const group = new THREE.Group();
  const material = createHologramMaterial(palette.hex);

  // Articulated deep-sea atmospheric diving suit silhouette (with shoulders, collar, tank, boots)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.26), material);
  torso.position.y = 1.18;
  group.add(torso);

  const chestRig = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.3), material);
  chestRig.position.set(0, 1.24, -0.02);
  group.add(chestRig);

  const shoulderGeo = new THREE.SphereGeometry(0.115, 12, 10);
  const leftShoulder = new THREE.Mesh(shoulderGeo, material);
  leftShoulder.position.set(-0.27, 1.38, 0);
  group.add(leftShoulder);
  const rightShoulder = new THREE.Mesh(shoulderGeo, material);
  rightShoulder.position.set(0.27, 1.38, 0);
  group.add(rightShoulder);

  // Twin diving oxygen tanks on back
  const tankGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.48, 12);
  const leftTank = new THREE.Mesh(tankGeo, material);
  leftTank.position.set(-0.1, 1.2, 0.2);
  group.add(leftTank);
  const rightTank = new THREE.Mesh(tankGeo, material);
  rightTank.position.set(0.1, 1.2, 0.2);
  group.add(rightTank);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.08, 16), material);
  collar.position.set(0, 1.49, 0);
  group.add(collar);

  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), material);
  head.add(helmet);

  // Subtle matte tinted visor (no blinding bloom!)
  const visorMat = new THREE.MeshBasicMaterial({
    color: palette.hex,
    transparent: true,
    opacity: 0.62,
  });
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.08, 0.06), visorMat);
  visor.position.set(0, 0.02, -0.145);
  head.add(visor);
  group.add(head);

  const legGeo = new THREE.CylinderGeometry(0.075, 0.068, 0.72, 10);
  const leftLeg = new THREE.Mesh(legGeo, material);
  leftLeg.position.set(-0.13, 0.42, 0);
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, material);
  rightLeg.position.set(0.13, 0.42, 0);
  group.add(rightLeg);

  const armGeo = new THREE.CylinderGeometry(0.055, 0.048, 0.56, 10);
  const leftArm = new THREE.Mesh(armGeo, material);
  leftArm.position.set(-0.31, 1.12, 0);
  group.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, material);
  rightArm.position.set(0.31, 1.12, 0);
  group.add(rightArm);

  // Subtle floor ring marker (not blinding neon!)
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.37, 32),
    new THREE.MeshBasicMaterial({
      color: palette.hex,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.035;
  group.add(halo);

  group.visible = false;

  return {
    group,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    halo,
    material,
    setActive(visible: boolean) {
      group.visible = visible;
    },
    updatePose(x, y, z, yaw, pitch, speed, elapsed, desync) {
      group.position.set(x, y, z);
      group.rotation.y = yaw;
      head.rotation.x = THREE.MathUtils.clamp(pitch, -0.7, 0.7);
      const stride = Math.min(1, speed / 3.4);
      const swing = Math.sin(elapsed * 9.5) * 0.48 * stride;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.7;
      rightArm.rotation.x = swing * 0.7;
      halo.scale.setScalar(1 + Math.sin(elapsed * 3.0) * 0.03);
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uDesync.value = desync;
    },
    dispose() {
      material.dispose();
      visorMat.dispose();
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
        }
      });
    },
  };
}
