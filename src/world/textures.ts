import * as THREE from 'three';

export interface PBRMaterialSet {
  titaniumWall: THREE.MeshStandardMaterial;
  darkHull: THREE.MeshStandardMaterial;
  gratedFloor: THREE.MeshStandardMaterial;
  wetConcrete: THREE.MeshStandardMaterial;
  hazardTrim: THREE.MeshStandardMaterial;
  reinforcedGlass: THREE.MeshPhysicalMaterial;
  podMetal: THREE.MeshStandardMaterial;
  rubberCable: THREE.MeshStandardMaterial;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(canvas: HTMLCanvasElement, rx = 1, ry = 1, isColor = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 8;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random for crisp repeatable PBR grain
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildBrushedTitanium() {
  const size = 512;
  const rand = mulberry32(101);
  const [albedoC, aCtx] = makeCanvas(size, size);
  const [roughC, rCtx] = makeCanvas(size, size);
  const [bumpC, bCtx] = makeCanvas(size, size);

  // Weathered naval steel-grey base (less cartoony, richer patina)
  aCtx.fillStyle = '#535c66';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#888888';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Fine mottled paint/oxidation variation so panels feel genuinely lived-in
  for (let i = 0; i < 65; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 28 + rand() * 88;
    const isWarm = rand() > 0.68;
    const g = aCtx.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0, isWarm ? 'rgba(92, 74, 58, 0.14)' : 'rgba(54, 62, 70, 0.18)');
    g.addColorStop(1, 'rgba(60, 68, 76, 0)');
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(px, py, rad, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Horizontal brushed metallic streaks & scratches
  for (let i = 0; i < 2800; i++) {
    const y = rand() * size;
    const x = rand() * size;
    const len = 24 + rand() * 140;
    const bright = Math.floor(72 + rand() * 68);
    aCtx.strokeStyle = `rgba(${bright + 4}, ${bright + 8}, ${bright + 12}, ${0.07 + rand() * 0.11})`;
    aCtx.lineWidth = rand() > 0.92 ? 1.5 : 1;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + len, y);
    aCtx.stroke();

    const rv = Math.floor(95 + rand() * 90);
    rCtx.strokeStyle = `rgba(${rv},${rv},${rv},0.26)`;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + len, y);
    rCtx.stroke();
  }

  // Welded panel seams + rust grime bleeding from crevices + recessed hex bolts
  const drawSeam = (px: number, py: number, pw: number, ph: number) => {
    // Crevice grime halo
    aCtx.strokeStyle = 'rgba(24, 20, 18, 0.42)';
    aCtx.lineWidth = 14;
    aCtx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
    aCtx.strokeStyle = 'rgba(14, 16, 18, 0.92)';
    aCtx.lineWidth = 3.5;
    aCtx.strokeRect(px, py, pw, ph);
    // Worn metallic bevel edge
    aCtx.strokeStyle = 'rgba(162, 174, 186, 0.24)';
    aCtx.lineWidth = 1.2;
    aCtx.strokeRect(px + 3, py + 3, pw - 6, ph - 6);

    bCtx.strokeStyle = '#141414';
    bCtx.lineWidth = 5;
    bCtx.strokeRect(px, py, pw, ph);
    rCtx.strokeStyle = '#dcdcdc';
    rCtx.lineWidth = 8;
    rCtx.strokeRect(px, py, pw, ph);

    const rivetPts = [
      [px + 14, py + 14],
      [px + pw - 14, py + 14],
      [px + 14, py + ph - 14],
      [px + pw - 14, py + ph - 14],
      [px + pw / 2, py + 14],
      [px + pw / 2, py + ph - 14],
      [px + 14, py + ph / 2],
      [px + pw - 14, py + ph / 2],
    ];
    for (const [rx, ry] of rivetPts) {
      aCtx.fillStyle = '#202428';
      aCtx.beginPath();
      aCtx.arc(rx, ry, 4.4, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.fillStyle = '#77808a';
      aCtx.beginPath();
      aCtx.arc(rx - 0.8, ry - 0.8, 2.3, 0, Math.PI * 2);
      aCtx.fill();

      // Tiny vertical rust/water streak below bolt
      if (rand() > 0.35) {
        const rg = aCtx.createLinearGradient(rx, ry + 3, rx, ry + 26 + rand() * 32);
        rg.addColorStop(0, 'rgba(62, 42, 28, 0.36)');
        rg.addColorStop(1, 'rgba(62, 42, 28, 0)');
        aCtx.fillStyle = rg;
        aCtx.fillRect(rx - 1.5, ry + 3, 3, 45);
      }

      bCtx.fillStyle = '#e8e8e8';
      bCtx.beginPath();
      bCtx.arc(rx, ry, 3.8, 0, Math.PI * 2);
      bCtx.fill();
    }
  };

  drawSeam(4, 4, 248, 248);
  drawSeam(260, 4, 248, 248);
  drawSeam(4, 260, 248, 248);
  drawSeam(260, 260, 248, 248);

  // Subtle salt-water condensation drip marks
  for (let i = 0; i < 48; i++) {
    const dx = rand() * size;
    const dy = rand() * 140;
    const dh = 80 + rand() * 270;
    const grad = aCtx.createLinearGradient(dx, dy, dx, dy + dh);
    grad.addColorStop(0, 'rgba(20, 24, 28, 0.28)');
    grad.addColorStop(1, 'rgba(20, 24, 28, 0)');
    aCtx.fillStyle = grad;
    aCtx.fillRect(dx, dy, 1.5 + rand() * 2.5, dh);

    rCtx.fillStyle = 'rgba(34,34,34,0.42)';
    rCtx.fillRect(dx, dy, 2.5 + rand() * 2.5, dh * 0.9);
  }

  return { albedoC, roughC, bumpC };
}

function buildGratedSteelFloor() {
  const size = 512;
  const rand = mulberry32(202);
  const [albedoC, aCtx] = makeCanvas(size, size);
  const [roughC, rCtx] = makeCanvas(size, size);
  const [bumpC, bCtx] = makeCanvas(size, size);

  // Dark recessed under-floor pit
  aCtx.fillStyle = '#121820';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#404040';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, size, size);

  // Diamond / grated steel ribs
  const step = 32;
  for (let y = 0; y < size; y += step) {
    aCtx.fillStyle = '#313a45';
    aCtx.fillRect(0, y, size, 10);
    aCtx.fillStyle = '#4c5968';
    aCtx.fillRect(0, y + 1, size, 2);
    bCtx.fillStyle = '#d4d4d4';
    bCtx.fillRect(0, y, size, 10);
    rCtx.fillStyle = '#555555';
    rCtx.fillRect(0, y, size, 10);
  }
  for (let x = 0; x < size; x += step * 2) {
    aCtx.fillStyle = '#2d3540';
    aCtx.fillRect(x, 0, 12, size);
    aCtx.fillStyle = '#536070';
    aCtx.fillRect(x + 2, 0, 2, size);
    bCtx.fillStyle = '#e8e8e8';
    bCtx.fillRect(x, 0, 12, size);
    rCtx.fillStyle = '#4a4a4a';
    rCtx.fillRect(x, 0, 12, size);
  }

  // Heavy border plate
  aCtx.strokeStyle = '#586778';
  aCtx.lineWidth = 10;
  aCtx.strokeRect(5, 5, size - 10, size - 10);
  bCtx.strokeStyle = '#ffffff';
  bCtx.lineWidth = 10;
  bCtx.strokeRect(5, 5, size - 10, size - 10);

  // Glossy wet puddles so lights gleam dramatically on the floor
  for (let i = 0; i < 12; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 40 + rand() * 80;
    const rg = rCtx.createRadialGradient(px, py, 4, px, py, rad);
    rg.addColorStop(0, 'rgba(18, 18, 18, 0.92)');
    rg.addColorStop(1, 'rgba(90, 90, 90, 0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.arc(px, py, rad, 0, Math.PI * 2);
    rCtx.fill();

    const ag = aCtx.createRadialGradient(px, py, 4, px, py, rad);
    ag.addColorStop(0, 'rgba(10, 20, 28, 0.45)');
    ag.addColorStop(1, 'rgba(10, 20, 28, 0)');
    aCtx.fillStyle = ag;
    aCtx.beginPath();
    aCtx.arc(px, py, rad, 0, Math.PI * 2);
    aCtx.fill();
  }

  return { albedoC, roughC, bumpC };
}

function buildHazardStripe() {
  const [albedoC, aCtx] = makeCanvas(512, 128);
  const [roughC, rCtx] = makeCanvas(512, 128);
  const rand = mulberry32(303);

  aCtx.fillStyle = '#d3931c';
  aCtx.fillRect(0, 0, 512, 128);
  aCtx.fillStyle = '#14171c';
  for (let x = -128; x < 640; x += 64) {
    aCtx.beginPath();
    aCtx.moveTo(x, 0);
    aCtx.lineTo(x + 32, 0);
    aCtx.lineTo(x + 128, 128);
    aCtx.lineTo(x + 96, 128);
    aCtx.closePath();
    aCtx.fill();
  }
  // Scuffs & grime
  rCtx.fillStyle = '#707070';
  rCtx.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 420; i++) {
    const sx = rand() * 512;
    const sy = rand() * 128;
    const sr = 1 + rand() * 6;
    aCtx.fillStyle = `rgba(30,30,30,${0.08 + rand() * 0.2})`;
    aCtx.fillRect(sx, sy, sr * 2, sr * 0.7);
    rCtx.fillStyle = `rgba(180,180,180,${0.18 + rand() * 0.3})`;
    rCtx.fillRect(sx, sy, sr * 2, sr * 0.7);
  }
  return { albedoC, roughC };
}

export function createPBRMaterials(): PBRMaterialSet {
  const ti = buildBrushedTitanium();
  const gr = buildGratedSteelFloor();
  const hz = buildHazardStripe();

  const tiAlbedo = configureTexture(ti.albedoC, 2, 1, true);
  const tiRough = configureTexture(ti.roughC, 2, 1, false);
  const tiBump = configureTexture(ti.bumpC, 2, 1, false);

  const grAlbedo = configureTexture(gr.albedoC, 6, 6, true);
  const grRough = configureTexture(gr.roughC, 6, 6, false);
  const grBump = configureTexture(gr.bumpC, 6, 6, false);

  const hzAlbedo = configureTexture(hz.albedoC, 3, 1, true);
  const hzRough = configureTexture(hz.roughC, 3, 1, false);

  return {
    titaniumWall: new THREE.MeshStandardMaterial({
      map: tiAlbedo,
      roughnessMap: tiRough,
      bumpMap: tiBump,
      bumpScale: 0.055,
      metalness: 0.45,
      roughness: 0.46,
    }),
    darkHull: new THREE.MeshStandardMaterial({
      color: 0x3b4858,
      map: tiAlbedo,
      roughnessMap: tiRough,
      bumpMap: tiBump,
      bumpScale: 0.055,
      metalness: 0.56,
      roughness: 0.42,
    }),
    gratedFloor: new THREE.MeshStandardMaterial({
      color: 0x9ab0c4,
      map: grAlbedo,
      roughnessMap: grRough,
      bumpMap: grBump,
      bumpScale: 0.085,
      metalness: 0.62,
      roughness: 0.34,
    }),
    wetConcrete: new THREE.MeshStandardMaterial({
      color: 0x262f3b,
      roughnessMap: grRough,
      bumpMap: tiBump,
      bumpScale: 0.04,
      metalness: 0.25,
      roughness: 0.62,
    }),
    hazardTrim: new THREE.MeshStandardMaterial({
      map: hzAlbedo,
      roughnessMap: hzRough,
      metalness: 0.35,
      roughness: 0.65,
    }),
    reinforcedGlass: new THREE.MeshPhysicalMaterial({
      color: 0x8fd6f2,
      transparent: true,
      opacity: 0.16,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      ior: 1.5,
      reflectivity: 0.95,
      depthWrite: false,
    }),
    podMetal: new THREE.MeshStandardMaterial({
      color: 0xd0d8e2,
      map: tiAlbedo,
      roughnessMap: tiRough,
      metalness: 0.68,
      roughness: 0.34,
    }),
    rubberCable: new THREE.MeshStandardMaterial({
      color: 0x11151b,
      roughness: 0.72,
      metalness: 0.12,
    }),
  };
}

// Stenciled naval bulkhead signage decal texture
export function createStencilSignTexture(title: string, subtitle: string, accent = '#d49a2a'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = 'rgba(28, 33, 38, 0.94)';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = 'rgba(185, 196, 206, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 148);
  ctx.fillStyle = accent;
  ctx.fillRect(14, 14, 12, 132);

  ctx.fillStyle = '#dde4ea';
  ctx.textAlign = 'left';
  ctx.font = '700 44px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.fillText(title, 44, 78);

  ctx.fillStyle = 'rgba(202, 212, 222, 0.72)';
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.fillText(subtitle, 44, 122);

  // Faint paint wear specks
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = `rgba(18, 22, 26, ${0.15 + Math.random() * 0.25})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 160, 2 + Math.random() * 4, 1.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Realistic analog pressure gauge dial texture
export function createGaugeDialTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#d8d6ce';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#252a30';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Danger arc
  ctx.strokeStyle = '#b6342a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(64, 64, 46, -0.35, 0.75);
  ctx.stroke();

  // Tick marks
  for (let i = 0; i <= 10; i++) {
    const a = 2.3 + i * 0.48;
    ctx.strokeStyle = '#222';
    ctx.lineWidth = i % 2 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38);
    ctx.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50);
    ctx.stroke();
  }
  // Needle
  ctx.strokeStyle = '#181818';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64 + 34, 64 - 16);
  ctx.stroke();
  ctx.fillStyle = '#333';
  ctx.beginPath();
  ctx.arc(64, 64, 6, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Create a luminous studio/abyss PMREM environment map so PBR steel/titanium walls shine naturally
export function createAbyssEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x132638);

  const ceilingGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: 0x2b4a64, side: THREE.DoubleSide })
  );
  ceilingGlow.position.set(0, 7, 0);
  ceilingGlow.rotation.x = Math.PI / 2;
  envScene.add(ceilingGlow);

  const stripMatCool = new THREE.MeshBasicMaterial({ color: 0xdff5ff });
  const stripMatAmber = new THREE.MeshBasicMaterial({ color: 0xffba66 });
  const stripMatOcean = new THREE.MeshBasicMaterial({ color: 0x1d7ea8 });

  const strip1 = new THREE.Mesh(new THREE.PlaneGeometry(18, 2.2), stripMatCool);
  strip1.position.set(0, 6.2, 0);
  strip1.rotation.x = Math.PI / 2;
  envScene.add(strip1);

  const strip2 = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.4), stripMatAmber);
  strip2.position.set(7.5, 2.6, 2);
  strip2.rotation.y = -Math.PI / 2;
  envScene.add(strip2);

  const strip3 = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), stripMatOcean);
  strip3.position.set(-8.5, 2.2, 0);
  strip3.rotation.y = Math.PI / 2;
  envScene.add(strip3);

  const frontFill = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 7),
    new THREE.MeshBasicMaterial({ color: 0x2c5674 })
  );
  frontFill.position.set(0, 2.5, -10);
  envScene.add(frontFill);

  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: 0x182634, side: THREE.DoubleSide })
  );
  floorBounce.position.set(0, -4, 0);
  floorBounce.rotation.x = -Math.PI / 2;
  envScene.add(floorBounce);

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return rt.texture;
}

// Soft radial bokeh glow texture so floating particles never look like square pixels
export function createSoftParticleTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(210, 240, 255, 0.65)');
  grad.addColorStop(1, 'rgba(120, 200, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// Luminous deep-sea abyss backdrop gradient with soft underwater caustic bands
export function createOceanBackdropTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0a3a57');
  grad.addColorStop(0.5, '#06263d');
  grad.addColorStop(1, '#02101c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle diagonal surface light shafts penetrating the abyss
  for (let i = 0; i < 6; i++) {
    const x = 40 + i * 82;
    const beam = ctx.createLinearGradient(x, 0, x + 55, 240);
    beam.addColorStop(0, 'rgba(92, 210, 255, 0.24)');
    beam.addColorStop(0.6, 'rgba(40, 150, 205, 0.08)');
    beam.addColorStop(1, 'rgba(0, 60, 100, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x - 16, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 88, 256);
    ctx.lineTo(x + 12, 256);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Live dynamic canvas texture helpers for diegetic screens
export interface DynamicDisplay {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
}

export function createDynamicDisplay(width = 512, height = 256): DynamicDisplay {
  const [canvas, ctx] = makeCanvas(width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return { canvas, ctx, texture };
}

export function drawWallClock(disp: DynamicDisplay, remaining: number, danger: boolean) {
  const { ctx, canvas, texture } = disp;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#070a0f';
  ctx.fillRect(0, 0, w, h);

  // Subtle LED grid
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  ctx.fillStyle = danger ? '#e04f43' : '#95bcc8';
  ctx.font = '600 20px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(danger ? 'CONTAINMENT CRITICAL' : 'LOOP TIMER // SEC', w / 2, 46);

  const clamped = Math.max(0, remaining);
  const text = clamped.toFixed(1).padStart(4, '0');
  ctx.save();
  ctx.shadowColor = danger ? 'rgba(220,70,58,0.45)' : 'rgba(130,190,210,0.3)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = danger ? '#ff7d70' : '#dce8ed';
  ctx.font = '700 132px "IBM Plex Mono", monospace';
  ctx.fillText(text, w / 2, 184);
  ctx.restore();

  ctx.fillStyle = danger ? 'rgba(235,120,110,0.75)' : 'rgba(155,175,188,0.62)';
  ctx.font = '500 18px "IBM Plex Mono", monospace';
  ctx.fillText('BOREALIS-04 · BULKHEAD B-02', w / 2, 232);
  texture.needsUpdate = true;
}

export function drawCRTMonitor(
  disp: DynamicDisplay,
  online: boolean,
  inWindow: boolean,
  loopTime: number,
  digit1: string
) {
  const { ctx, canvas, texture } = disp;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#04090c';
  ctx.fillRect(0, 0, w, h);

  if (online && inWindow) {
    ctx.fillStyle = 'rgba(20, 90, 110, 0.25)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    ctx.fillStyle = '#38e8ff';
    ctx.font = '600 22px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ARCHIVE FRAGMENT // DIGIT [1]', w / 2, 66);

    ctx.save();
    ctx.shadowColor = '#38e8ff';
    ctx.shadowBlur = 28;
    ctx.fillStyle = '#d8fbff';
    ctx.font = '700 132px "IBM Plex Mono", monospace';
    ctx.fillText(digit1, w / 2, 198);
    ctx.restore();

    ctx.fillStyle = '#7de6ff';
    ctx.font = '500 18px "IBM Plex Mono", monospace';
    ctx.fillText('SYNC WINDOW 0:15 — 0:35 ACTIVE', w / 2, 238);
  } else if (!online) {
    ctx.fillStyle = '#ff9d3a';
    ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('POWER LOST', w / 2, 112);
    ctx.fillStyle = 'rgba(255,157,58,0.65)';
    ctx.font = '500 17px "IBM Plex Mono", monospace';
    ctx.fillText('HOLD SHUTTER PAD TO ENERGIZE CRT', w / 2, 148);
    ctx.fillText('DATA WINDOW: 0:15 — 0:35', w / 2, 178);
  } else {
    ctx.fillStyle = '#538aa0';
    ctx.font = '600 23px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SIGNAL BUFFERING...', w / 2, 110);
    ctx.fillStyle = '#73b3ca';
    ctx.font = '500 18px "IBM Plex Mono", monospace';
    ctx.fillText(`WINDOW OPENS 0:15 — 0:35  (NOW 0:${Math.floor(loopTime).toString().padStart(2, '0')})`, w / 2, 152);
  }

  // CRT scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);
  texture.needsUpdate = true;
}

export function drawCameraMonitor(disp: DynamicDisplay, active: boolean, digit3: string) {
  const { ctx, canvas, texture } = disp;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#05080b';
  ctx.fillRect(0, 0, w, h);

  if (active) {
    // Simulated turbine hallway monochrome camera feed
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#10221c');
    grad.addColorStop(1, '#08120f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(80, 255, 170, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(150, 120);
    ctx.lineTo(362, 120);
    ctx.lineTo(w, h);
    ctx.stroke();

    ctx.fillStyle = '#47ffaa';
    ctx.font = '600 18px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('● REC  CAM-03 // TURBINE BAY', 24, 38);
    ctx.textAlign = 'center';
    ctx.fillText('OVERRIDE STENCIL // DIGIT [3]', w / 2, 76);

    ctx.save();
    ctx.shadowColor = '#38f29c';
    ctx.shadowBlur = 26;
    ctx.fillStyle = '#d0ffea';
    ctx.font = '700 124px "IBM Plex Mono", monospace';
    ctx.fillText(digit3, w / 2, 198);
    ctx.restore();
  } else {
    ctx.fillStyle = '#ff6b4a';
    ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('NO CAMERA SIGNAL', w / 2, 114);
    ctx.fillStyle = 'rgba(255,140,110,0.7)';
    ctx.font = '500 17px "IBM Plex Mono", monospace';
    ctx.fillText('ENGAGE BREAKER LEVER TO LINK CAM-03', w / 2, 152);
  }

  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);
  texture.needsUpdate = true;
}

export function drawUVStencil(disp: DynamicDisplay, digit2: string) {
  const { ctx, canvas, texture } = disp;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255, 80, 145, 0.95)';
  ctx.textAlign = 'center';
  ctx.font = '600 32px "IBM Plex Mono", monospace';
  ctx.fillText('DIGIT [2]', w / 2, 66);
  ctx.save();
  ctx.shadowColor = '#ff3880';
  ctx.shadowBlur = 32;
  ctx.font = '700 165px "IBM Plex Mono", monospace';
  ctx.fillText(digit2, w / 2, 224);
  ctx.restore();
  texture.needsUpdate = true;
}

export function drawPodStatusScreen(
  disp: DynamicDisplay,
  coolantOk: boolean,
  keypadOk: boolean,
  clampOk: boolean
) {
  const { ctx, canvas, texture } = disp;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#060c12';
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.font = '700 26px "IBM Plex Mono", monospace';
  const allReady = coolantOk && keypadOk && clampOk;
  ctx.fillStyle = allReady ? '#38f29c' : '#ffd166';
  ctx.fillText(allReady ? 'LAUNCH READY // ENTER POD' : 'ESCAPE POD INTERLOCKS', w / 2, 46);

  const row = (y: number, label: string, ok: boolean) => {
    ctx.fillStyle = ok ? 'rgba(56,242,156,0.16)' : 'rgba(255,90,90,0.12)';
    ctx.fillRect(36, y - 30, w - 72, 44);
    ctx.strokeStyle = ok ? '#38f29c' : '#ff5e5e';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, y - 30, w - 72, 44);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#d8e9f8';
    ctx.font = '600 20px "IBM Plex Mono", monospace';
    ctx.fillText(label, 54, y - 1);
    ctx.textAlign = 'right';
    ctx.fillStyle = ok ? '#38f29c' : '#ff6b6b';
    ctx.fillText(ok ? 'LOCKED IN' : 'REQUIRED', w - 54, y - 1);
  };

  row(104, '1. COOLANT VALVE', coolantOk);
  row(160, '2. OVERRIDE KEYPAD', keypadOk);
  row(216, '3. HYDRAULIC CLAMP', clampOk);

  texture.needsUpdate = true;
}
