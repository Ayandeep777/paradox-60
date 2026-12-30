import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {
  ClueState,
  ECHO_PALETTE,
  EchoActionEvent,
  EchoColorKey,
  EchoFrame,
  EchoRecording,
  GamePhase,
  GameSnapshot,
  InteractPrompt,
  LOOP_DURATION,
  OVERRIDE_CODE,
  OVERRIDE_CODE_STR,
  QualityPreset,
  RunStats,
} from '../types';
import { SoundEngine } from '../audio/soundEngine';
import { createAbyssEnvironment, drawCameraMonitor, drawCRTMonitor, drawPodStatusScreen, drawWallClock } from '../world/textures';
import { StationWorld, buildStationWorld } from '../world/environment';
import { EchoRig, createEchoRig } from '../world/echoMesh';

const TemporalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRewind: { value: 0 },
    uParadox: { value: 0 },
    uBlackout: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uRewind;
    uniform float uParadox;
    uniform float uBlackout;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      float glitch = uRewind * 0.018 + uParadox * 0.022;
      if (glitch > 0.0005) {
        uv.x += sin(uv.y * 80.0 + uTime * 40.0) * glitch * 0.5;
      }

      float chroma = 0.00025 + uRewind * 0.015 + uParadox * 0.01;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + vec2(chroma, 0.0)).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - vec2(chroma, 0.0)).b;

      // Subtle cinematic vignette (brighter edges so side walls & viewport shine!)
      vec2 vig = vUv - 0.5;
      float vignette = smoothstep(1.05, 0.32, dot(vig, vig) * 1.15);
      col *= mix(0.84, 1.0, vignette);

      // Blackout slight cool-crimson shift
      col = mix(col, col * vec3(1.12, 0.86, 1.02), uBlackout * 0.5);

      // Scanline overlay during rewind/paradox
      float scan = sin(vUv.y * 540.0 + uTime * 28.0) * 0.04 * (uRewind + uParadox);
      col -= scan;

      // Subtle film grain
      float grain = (rand(vUv + fract(uTime * 0.37)) - 0.5) * 0.026;
      col += grain;

      // Brief rewind white flash pulse
      col = mix(col, vec3(0.75, 0.94, 1.0), smoothstep(0.75, 1.0, uRewind) * 0.38);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

const SLOT_COLORS: EchoColorKey[] = ['cyan', 'amber', 'emerald'];
const SPAWN_POS = new THREE.Vector3(0, 0, 10.9);
const EYE_HEIGHT = 1.68;
const PLAYER_RADIUS = 0.42;

export class GameEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: GameSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private temporalPass: ShaderPass;
  private world: StationWorld;
  private sound = new SoundEngine();
  private envMap: THREE.Texture;

  private echoRigs: [EchoRig, EchoRig, EchoRig];
  private echoRecordings: [EchoRecording | null, EchoRecording | null, EchoRecording | null] = [null, null, null];
  private activeEchoSlot: 0 | 1 | 2 = 0;
  private currentFrames: EchoFrame[] = [];
  private currentEvents: EchoActionEvent[] = [];
  private currentCrossedBulkheadAt: number | null = null;
  private recordTimer = 0;

  private rafId = 0;
  private lastFrameTs = 0;
  private elapsedGlobal = 0;
  private snapshotAccum = 0;
  private screenDrawAccum = 0;
  private disposed = false;

  // Game state
  private phase: GamePhase = 'title';
  private quality: QualityPreset = 'high';
  private loopNumber = 1;
  private loopTime = 0;
  private totalPlaySeconds = 0;
  private paradoxCount = 0;
  private paradoxFlash = 0;
  private rewindTimer = 0;
  private launchTimer = 0;
  private echoParadoxTriggered: [boolean, boolean, boolean] = [false, false, false];
  private tabletOpen = false;
  private keypadOpen = false;
  private runStats: RunStats | null = null;

  private toast: GameSnapshot['toast'] = null;
  private toastTimer = 0;
  private toastSeq = 0;

  // Player controls
  private playerPos = SPAWN_POS.clone();
  private playerVel = new THREE.Vector3();
  private yaw = 0; // 0 looks down -Z
  private pitch = -0.05;
  private keys = new Set<string>();
  private isPointerLocked = false;
  private isMouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private sensitivity = 1.0; // Multiplier applied to base low sensitivity (0.2 .. 2.5)
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualSprint = false;
  private lookTouchId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;

  // Raycasting & puzzle state
  private raycaster = new THREE.Raycaster();
  private currentPrompt: InteractPrompt | null = null;
  private leverBLatchTimer = 0;
  private breakerLatchTimer = 0;
  private coolantHoldTimer = 0;
  private keypadUnlocked = false;
  private bulkheadOpenAmt = 0;
  private podDoorOpenAmt = 0;
  private lastPlateAActive = false;
  private lastBulkheadOpen = false;
  private lastPodDoorOpen = false;

  private clues: ClueState = {
    digit1Discovered: false,
    digit2Discovered: false,
    digit3Discovered: false,
    digits: [...OVERRIDE_CODE] as [string, string, string],
  };

  constructor(container: HTMLElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040910);
    this.scene.fog = new THREE.FogExp2(0x0a1c2c, 0.026);

    this.envMap = createAbyssEnvironment(this.renderer);
    this.scene.environment = this.envMap;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.1, 80);
    this.camera.rotation.order = 'YXZ';

    this.world = buildStationWorld(OVERRIDE_CODE[0], OVERRIDE_CODE[1], OVERRIDE_CODE[2]);
    this.scene.add(this.world.root);

    this.echoRigs = [
      createEchoRig('cyan'),
      createEchoRig('amber'),
      createEchoRig('emerald'),
    ];
    this.echoRigs.forEach((rig) => this.scene.add(rig.group));

    // Subtle realistic bloom (only delicate halation on crisp LEDs — zero blinding flares!)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.14, 0.35, 0.94);
    this.composer.addPass(this.bloomPass);
    this.temporalPass = new ShaderPass(TemporalShader);
    this.composer.addPass(this.temporalPass);

    try {
      const saved = localStorage.getItem('paradox60_sens');
      if (saved) {
        const parsed = parseFloat(saved);
        if (!Number.isNaN(parsed)) this.sensitivity = THREE.MathUtils.clamp(parsed, 0.2, 2.5);
      }
    } catch {
      // ignore storage errors
    }

    this.bindEvents();
    const isMobileInit =
      window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 900;
    this.applyQuality(isMobileInit ? 'balanced' : 'high');
    this.updateCameraProjection(w, h);
    this.pushSnapshot();

    this.lastFrameTs = performance.now();
    this.loop(this.lastFrameTs);
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    this.renderer.domElement.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    this.renderer.domElement.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    this.renderer.domElement.addEventListener('touchend', this.handleTouchEnd);
    this.renderer.domElement.addEventListener('touchcancel', this.handleTouchEnd);
  }

  private updateCameraProjection(w: number, h: number) {
    const aspect = w / Math.max(1, h);
    this.camera.aspect = aspect;
    // Widen vertical FOV slightly on portrait phones so players keep wide horizontal awareness
    this.camera.fov = aspect < 1 ? Math.min(82, 64 / Math.max(0.74, aspect)) : 64;
    this.camera.updateProjectionMatrix();
  }

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.updateCameraProjection(w, h);
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  };

  private handleTouchStart = (e: TouchEvent) => {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.tabletOpen || this.keypadOpen) return;
    if (this.lookTouchId !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    this.lookTouchId = touch.identifier;
    this.lastTouchX = touch.clientX;
    this.lastTouchY = touch.clientY;
  };

  private handleTouchMove = (e: TouchEvent) => {
    if (this.lookTouchId === null) return;
    if (this.phase !== 'playing' || this.tabletOpen || this.keypadOpen) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.lookTouchId) {
        e.preventDefault();
        const dx = t.clientX - this.lastTouchX;
        const dy = t.clientY - this.lastTouchY;
        this.lastTouchX = t.clientX;
        this.lastTouchY = t.clientY;
        const touchSens = 0.0024 * this.sensitivity;
        this.yaw -= dx * touchSens;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * touchSens, -1.25, 1.25);
        break;
      }
    }
  };

  private handleTouchEnd = (e: TouchEvent) => {
    if (this.lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.lookTouchId) {
        this.lookTouchId = null;
        break;
      }
    }
  };

  private handlePointerLockChange = () => {
    this.isPointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.pushSnapshot();
  };

  private handleMouseDown = (e: MouseEvent) => {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.tabletOpen || this.keypadOpen) return;
    if (e.button !== 0) return;
    this.isMouseDragging = true;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    if (!this.isPointerLocked && this.renderer.domElement.requestPointerLock) {
      try {
        this.renderer.domElement.requestPointerLock();
      } catch {
        // Fallback drag look handles environments blocking pointer lock
      }
    }
  };

  private handleMouseUp = () => {
    this.isMouseDragging = false;
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing' || this.tabletOpen || this.keypadOpen) return;
    // Much calmer base sensitivity scaled by player preference (0.2x .. 2.5x)
    const baseSens = 0.00095 * this.sensitivity;
    if (this.isPointerLocked) {
      this.yaw -= e.movementX * baseSens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * baseSens, -1.25, 1.25);
    } else if (this.isMouseDragging) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.yaw -= dx * baseSens * 1.45;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * baseSens * 1.45, -1.25, 1.25);
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    this.sound.unlock();
    const code = e.code;
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      if (this.phase === 'playing') e.preventDefault();
    }

    if (this.phase !== 'playing') return;

    if (code === 'Tab') {
      this.toggleTablet();
      return;
    }
    if (code === 'Escape') {
      if (this.keypadOpen) this.closeKeypad();
      else if (this.tabletOpen) this.toggleTablet(false);
      return;
    }
    if (this.tabletOpen || this.keypadOpen) return;

    this.keys.add(code);

    if (code === 'KeyE') {
      this.triggerInteract();
    } else if (code === 'KeyR') {
      this.triggerRewind('MANUAL TEMPORAL REWIND');
    } else if (code === 'Digit1') {
      this.selectEchoSlot(0);
    } else if (code === 'Digit2') {
      this.selectEchoSlot(1);
    } else if (code === 'Digit3') {
      this.selectEchoSlot(2);
    } else if (code === 'KeyM') {
      this.toggleMute();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  // =========================================================================
  // PUBLIC API FOR REACT UI
  // =========================================================================
  startGame() {
    this.sound.unlock();
    this.sound.playDoorOpen();
    this.phase = 'playing';
    this.loopNumber = 1;
    this.loopTime = 0;
    this.totalPlaySeconds = 0;
    this.paradoxCount = 0;
    this.paradoxFlash = 0;
    this.runStats = null;
    this.echoRecordings = [null, null, null];
    this.activeEchoSlot = 0;
    this.clues = {
      digit1Discovered: false,
      digit2Discovered: false,
      digit3Discovered: false,
      digits: [...OVERRIDE_CODE] as [string, string, string],
    };
    this.resetLoopState();
    this.showToast('LOOP 01 INITIALIZED — STAND ON PAD A OR PRESS [H] FOR HINT', 'info', 4.5);
    this.pushSnapshot();
  }

  restartGame() {
    this.startGame();
  }

  toggleMute() {
    this.sound.unlock();
    this.sound.setMuted(!this.sound.getMuted());
    this.pushSnapshot();
  }

  setSensitivity(value: number) {
    this.sensitivity = THREE.MathUtils.clamp(Math.round(value * 10) / 10, 0.2, 2.5);
    try {
      localStorage.setItem('paradox60_sens', String(this.sensitivity));
    } catch {
      // ignore storage errors
    }
    this.pushSnapshot();
  }

  applyQuality(q: QualityPreset) {
    this.quality = q;
    if (q === 'balanced') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.bloomPass.enabled = false;
    } else if (q === 'high') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.14;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.2;
    }
    this.pushSnapshot();
  }

  toggleTablet(force?: boolean) {
    const next = force !== undefined ? force : !this.tabletOpen;
    this.tabletOpen = next;
    this.keys.clear();
    if (next && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.pushSnapshot();
  }

  closeKeypad() {
    this.keypadOpen = false;
    this.pushSnapshot();
  }

  submitKeypad(code: string): boolean {
    if (code === OVERRIDE_CODE_STR) {
      this.keypadUnlocked = true;
      this.keypadOpen = false;
      this.sound.playClueChime();
      this.recordEvent('keypad_unlock', 'OVERRIDE CODE ACCEPTED');
      this.showToast('OVERRIDE ACCEPTED — KEYPAD LOCKED IN', 'success', 3.2);
      this.pushSnapshot();
      return true;
    }
    this.sound.playBeep(false);
    this.showToast('INVALID OVERRIDE CODE — CHECK CLUES [TAB]', 'warning', 2.4);
    return false;
  }

  selectEchoSlot(slot: 0 | 1 | 2) {
    this.activeEchoSlot = slot;
    this.showToast(`RECORDING TARGET: ${ECHO_PALETTE[SLOT_COLORS[slot]].label}`, 'info', 2.0);
    this.pushSnapshot();
  }

  toggleEchoLock(slot: 0 | 1 | 2) {
    const rec = this.echoRecordings[slot];
    if (!rec) return;
    rec.locked = !rec.locked;
    this.sound.playSwitch(rec.locked);
    this.pushSnapshot();
  }

  deleteEcho(slot: 0 | 1 | 2) {
    this.echoRecordings[slot] = null;
    this.echoRigs[slot].setActive(false);
    this.sound.playSwitch(false);
    this.pushSnapshot();
  }

  triggerRewind(reason?: string) {
    if (this.phase !== 'playing') return;
    this.sound.playRewind();
    this.tabletOpen = false;
    this.keypadOpen = false;
    this.keys.clear();
    if (document.pointerLockElement) document.exitPointerLock?.();

    // Save current loop recording into selected slot unless locked
    if (this.currentFrames.length > 5) {
      const targetRec = this.echoRecordings[this.activeEchoSlot];
      if (!targetRec || !targetRec.locked) {
        this.echoRecordings[this.activeEchoSlot] = {
          id: this.loopNumber,
          slotIndex: this.activeEchoSlot,
          color: SLOT_COLORS[this.activeEchoSlot],
          label: ECHO_PALETTE[SLOT_COLORS[this.activeEchoSlot]].label,
          duration: this.loopTime,
          frames: this.currentFrames,
          events: this.currentEvents,
          locked: false,
          crossedBulkheadAt: this.currentCrossedBulkheadAt,
        };
      }
    }

    // Smart auto-advance to next empty slot so players naturally layer echoes
    const emptyIdx = this.echoRecordings.findIndex((r) => r === null);
    if (emptyIdx !== -1) {
      this.activeEchoSlot = emptyIdx as 0 | 1 | 2;
    }

    this.phase = 'rewinding';
    this.rewindTimer = 0;
    this.showToast(reason || `ECHO RECORDED — REWINDING TO 0:00`, 'info', 2.8);
    this.pushSnapshot();
  }

  private resetLoopState() {
    this.playerPos.copy(SPAWN_POS);
    this.playerVel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = -0.05;
    this.loopTime = 0;
    this.currentFrames = [];
    this.currentEvents = [];
    this.currentCrossedBulkheadAt = null;
    this.recordTimer = 0;
    this.leverBLatchTimer = 0;
    this.breakerLatchTimer = 0;
    this.coolantHoldTimer = 0;
    this.keypadUnlocked = false;
    this.bulkheadOpenAmt = 0;
    this.podDoorOpenAmt = 0;
    this.lastPlateAActive = false;
    this.lastBulkheadOpen = false;
    this.lastPodDoorOpen = false;
    this.echoParadoxTriggered = [false, false, false];
    this.world.escapePodGroup.position.set(0, 0, -10.6);
  }

  private recordEvent(type: EchoActionEvent['type'], label: string) {
    this.currentEvents.push({ t: this.loopTime, type, label });
  }

  private showToast(text: string, tone: 'info' | 'warning' | 'success' | 'paradox', duration = 3.0) {
    this.toastSeq++;
    this.toast = { id: this.toastSeq, text, tone };
    this.toastTimer = duration;
  }

  // =========================================================================
  // INTERACTIONS & RAYCAST
  // =========================================================================
  interact() {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.tabletOpen || this.keypadOpen) return;
    this.triggerInteract();
  }

  setVirtualMove(x: number, y: number) {
    this.virtualMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.virtualMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  setVirtualSprint(active: boolean) {
    this.virtualSprint = active;
  }

  private triggerInteract() {
    if (!this.currentPrompt) return;
    const id = this.currentPrompt.id;
    if (id === 'lever_b') {
      this.leverBLatchTimer = 18.0;
      this.sound.playSwitch(true);
      this.recordEvent('lever_b', 'ENGAGED LEVER B');
      this.showToast('LEVER B LATCHED (18s) — COMBINE WITH PLATE A', 'info', 2.4);
    } else if (id === 'breaker_lever') {
      this.breakerLatchTimer = 22.0;
      this.sound.playSwitch(true);
      this.recordEvent('breaker_lever', 'POWERED CAM-03');
      this.showToast('BREAKER ACTIVE (22s) — CHECK CAM-03 MONITOR', 'success', 2.8);
    } else if (id === 'coolant_valve') {
      this.coolantHoldTimer = 24.0;
      this.sound.playSwitch(true);
      this.recordEvent('coolant_valve', 'OPENED COOLANT');
      this.showToast('COOLANT PRESSURIZED (24s)', 'success', 2.6);
    } else if (id === 'keypad_unlock') {
      this.keypadOpen = true;
      this.keys.clear();
      if (document.pointerLockElement) document.exitPointerLock?.();
      this.pushSnapshot();
    } else if (id === 'launch_pod') {
      if (this.coolantHoldTimer > 0 && this.keypadUnlocked && this.isClampPadActive()) {
        this.initiateLaunch();
      } else {
        this.sound.playBeep(false);
        this.showToast('INTERLOCKS INCOMPLETE — CHECK OVERHEAD STATUS', 'warning', 2.8);
      }
    }
  }

  private initiateLaunch() {
    this.phase = 'launching';
    this.launchTimer = 0;
    this.keys.clear();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.sound.playLaunch();
    const cluesFound =
      (this.clues.digit1Discovered ? 1 : 0) +
      (this.clues.digit2Discovered ? 1 : 0) +
      (this.clues.digit3Discovered ? 1 : 0);
    const rank: RunStats['rank'] =
      this.loopNumber <= 4 && this.paradoxCount === 0
        ? 'S'
        : this.loopNumber <= 7
          ? 'A'
          : 'B';
    this.runStats = {
      loopsUsed: this.loopNumber,
      paradoxCount: this.paradoxCount,
      cluesFound,
      totalElapsedSec: this.totalPlaySeconds,
      escapeTimeInLoop: this.loopTime,
      rank,
    };
    this.pushSnapshot();
  }

  private isPosOnPad(x: number, z: number, padX: number, padZ: number, radius: number): boolean {
    const dx = x - padX;
    const dz = z - padZ;
    return dx * dx + dz * dz <= (radius + 0.25) * (radius + 0.25);
  }

  private getActiveActorsPositions(): Array<{ x: number; z: number; isPlayer: boolean }> {
    const list: Array<{ x: number; z: number; isPlayer: boolean }> = [
      { x: this.playerPos.x, z: this.playerPos.z, isPlayer: true },
    ];
    for (let i = 0; i < 3; i++) {
      const rig = this.echoRigs[i];
      if (rig.group.visible) {
        list.push({ x: rig.group.position.x, z: rig.group.position.z, isPlayer: false });
      }
    }
    return list;
  }

  private isPadActive(padX: number, padZ: number, radius: number): boolean {
    return this.getActiveActorsPositions().some((p) => this.isPosOnPad(p.x, p.z, padX, padZ, radius));
  }

  private isClampPadActive(): boolean {
    return this.isPadActive(this.world.clampPad.x, this.world.clampPad.z, this.world.clampPad.radius);
  }

  // =========================================================================
  // MAIN LOOP
  // =========================================================================
  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastFrameTs) / 1000;
    this.lastFrameTs = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsedGlobal += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast = null;
    }
    this.paradoxFlash = Math.max(0, this.paradoxFlash - dt * 1.4);

    if (this.phase === 'title') {
      this.updateTitleCamera();
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt);
    } else if (this.phase === 'rewinding') {
      this.updateRewind(dt);
    } else if (this.phase === 'launching') {
      this.updateLaunch(dt);
    } else if (this.phase === 'escaped') {
      this.updateEscapedCamera();
    }

    this.updateAtmosphere(dt);

    // Temporal post-process uniforms
    this.temporalPass.uniforms.uTime.value = this.elapsedGlobal;
    this.temporalPass.uniforms.uRewind.value =
      this.phase === 'rewinding' ? Math.sin(Math.min(1, this.rewindTimer / 1.25) * Math.PI) : 0;
    this.temporalPass.uniforms.uParadox.value = this.paradoxFlash;
    const blackout = this.phase === 'playing' && this.loopTime >= 38 && this.loopTime <= 48 ? 1 : 0;
    this.temporalPass.uniforms.uBlackout.value = THREE.MathUtils.lerp(
      this.temporalPass.uniforms.uBlackout.value as number,
      blackout,
      dt * 4
    );

    this.composer.render();

    this.snapshotAccum += dt;
    if (this.snapshotAccum >= 0.08) {
      this.snapshotAccum = 0;
      this.pushSnapshot();
    }
  };

  private updateTitleCamera() {
    const t = this.elapsedGlobal;
    // Frame the full Airlock: ocean viewport left, Plate A + full cyan Echo, bulkhead clock, Lever B right
    this.camera.position.set(
      1.6 + Math.sin(t * 0.16) * 0.9,
      1.92 + Math.sin(t * 0.28) * 0.06,
      10.8 + Math.cos(t * 0.12) * 0.5
    );
    this.camera.lookAt(-0.4 + Math.sin(t * 0.09) * 0.3, 1.55, 3.6);

    // Full-body cyan Chrono-Echo clearly visible on Plate A
    const px = -2.6 + Math.sin(t * 0.55) * 0.35;
    const pz = 6.2 + Math.cos(t * 0.55) * 0.3;
    this.echoRigs[0].setActive(true);
    this.echoRigs[0].updatePose(px, 0, pz, Math.atan2(Math.cos(t * 0.55), -Math.sin(t * 0.55)), 0, 0.9, t, 0);
    this.echoRigs[1].setActive(false);
    this.echoRigs[2].setActive(false);
  }

  private updateGameplay(dt: number) {
    this.totalPlaySeconds += dt;
    if (!this.tabletOpen && !this.keypadOpen) {
      this.loopTime += dt;
    }

    if (this.loopTime >= LOOP_DURATION) {
      this.triggerRewind('CONTAINMENT MELTDOWN — ECHO RECORDED');
      return;
    }

    this.updatePlayerMovement(dt);
    this.updateEchoPlayback(dt);

    // Record current frame at 30 Hz
    this.recordTimer += dt;
    if (this.recordTimer >= 1 / 30) {
      this.recordTimer = 0;
      this.currentFrames.push({
        t: this.loopTime,
        x: this.playerPos.x,
        y: this.playerPos.y,
        z: this.playerPos.z,
        yaw: this.yaw,
        pitch: this.pitch,
        holdingValve: this.coolantHoldTimer > 22.8,
        holdingLeverB: this.leverBLatchTimer > 16.8,
        holdingBreaker: this.breakerLatchTimer > 20.8,
      });
    }

    if (this.currentCrossedBulkheadAt === null && this.playerPos.z < 2.55) {
      this.currentCrossedBulkheadAt = this.loopTime;
    }

    // Decay latches
    this.leverBLatchTimer = Math.max(0, this.leverBLatchTimer - dt);
    this.breakerLatchTimer = Math.max(0, this.breakerLatchTimer - dt);
    this.coolantHoldTimer = Math.max(0, this.coolantHoldTimer - dt);

    // Puzzle state evaluation
    const plateAActive = this.isPadActive(this.world.plateA.x, this.world.plateA.z, this.world.plateA.radius);
    const shutterActive = this.isPadActive(this.world.shutterPad.x, this.world.shutterPad.z, this.world.shutterPad.radius);
    const clampActive = this.isClampPadActive();

    if (plateAActive !== this.lastPlateAActive) {
      this.lastPlateAActive = plateAActive;
      this.sound.playPlate(plateAActive);
    }

    const leverBActive = this.leverBLatchTimer > 0;
    const breakerActive = this.breakerLatchTimer > 0;
    const coolantActive = this.coolantHoldTimer > 0;
    const bulkheadOpen = plateAActive && leverBActive;
    const podReady = coolantActive && this.keypadUnlocked && clampActive;

    if (bulkheadOpen !== this.lastBulkheadOpen) {
      this.lastBulkheadOpen = bulkheadOpen;
      this.sound.playDoorOpen();
      if (bulkheadOpen) {
        this.showToast('BULKHEAD UNLOCKED — ENTER CONTROL BAY', 'success', 3.0);
      }
    }

    if (podReady !== this.lastPodDoorOpen) {
      this.lastPodDoorOpen = podReady;
      this.sound.playDoorOpen();
      if (podReady) {
        this.showToast('ALL INTERLOCKS LOCKED — BOARD ESCAPE POD!', 'success', 4.0);
      }
    }

    // Animate doors smoothly
    this.bulkheadOpenAmt = THREE.MathUtils.lerp(this.bulkheadOpenAmt, bulkheadOpen ? 1 : 0, dt * 4.5);
    this.world.bulkheadLeft.position.x = -0.69 - this.bulkheadOpenAmt * 1.28;
    this.world.bulkheadRight.position.x = 0.69 + this.bulkheadOpenAmt * 1.28;
    this.world.bulkheadCollider.enabled = this.bulkheadOpenAmt < 0.72;

    this.podDoorOpenAmt = THREE.MathUtils.lerp(this.podDoorOpenAmt, podReady ? 1 : 0, dt * 4.5);
    this.world.podDoorLeft.position.x = -0.69 - this.podDoorOpenAmt * 1.28;
    this.world.podDoorRight.position.x = 0.69 + this.podDoorOpenAmt * 1.28;
    this.world.podDoorCollider.enabled = this.podDoorOpenAmt < 0.72;

    // Animate levers & valve wheel
    this.world.leverBHandle.rotation.x = THREE.MathUtils.lerp(
      this.world.leverBHandle.rotation.x,
      leverBActive ? 0.62 : -0.55,
      dt * 8
    );
    this.world.breakerHandle.rotation.x = THREE.MathUtils.lerp(
      this.world.breakerHandle.rotation.x,
      breakerActive ? 0.62 : -0.55,
      dt * 8
    );
    if (coolantActive) {
      this.world.coolantWheel.rotation.z += dt * 1.4;
    }

    // Pad glow feedback (restrained industrial status strips)
    this.world.plateA.ringMat.emissiveIntensity = plateAActive ? 1.1 : 0.28;
    this.world.plateA.plateMesh.position.y = plateAActive ? 0.025 : 0.045;
    this.world.shutterPad.ringMat.emissiveIntensity = shutterActive ? 1.1 : 0.28;
    this.world.shutterPad.plateMesh.position.y = shutterActive ? 0.025 : 0.045;
    this.world.clampPad.ringMat.emissiveIntensity = clampActive ? 1.1 : 0.28;
    this.world.clampPad.plateMesh.position.y = clampActive ? 0.025 : 0.045;

    // Conduit emissives (muted naval tones)
    this.world.setConduitGlow(this.world.conduitPlateA, plateAActive, 0x6ea8bc);
    this.world.setConduitGlow(this.world.conduitLeverB, leverBActive, 0xc29552);
    this.world.setConduitGlow(this.world.conduitShutter, shutterActive, 0x6ea8bc);
    this.world.setConduitGlow(this.world.conduitBreaker, breakerActive, 0x68ab8e);
    this.world.setConduitGlow(this.world.conduitCoolant, coolantActive, 0x6ea8bc);
    this.world.setConduitGlow(this.world.conduitKeypad, this.keypadUnlocked, 0xc29552);
    this.world.setConduitGlow(this.world.conduitClamp, clampActive, 0x68ab8e);

    // Clue auto-discovery when inside Control Bay & observing active clues
    const inControlBay = this.playerPos.z < 3.0 && this.playerPos.z > -8.0;
    const crtInWindow = this.loopTime >= 15 && this.loopTime <= 35;
    const blackout = this.loopTime >= 38 && this.loopTime <= 48;

    if (!this.clues.digit1Discovered && inControlBay && shutterActive && crtInWindow) {
      this.clues.digit1Discovered = true;
      this.sound.playClueChime();
      this.showToast(`CLUE 1/3 DISCOVERED: DIGIT [1] = ${OVERRIDE_CODE[0]}`, 'success', 4.0);
    }
    if (!this.clues.digit2Discovered && inControlBay && blackout) {
      this.clues.digit2Discovered = true;
      this.sound.playClueChime();
      this.showToast(`CLUE 2/3 DISCOVERED (UV BLACKOUT): DIGIT [2] = ${OVERRIDE_CODE[1]}`, 'success', 4.0);
    }
    if (!this.clues.digit3Discovered && inControlBay && breakerActive) {
      this.clues.digit3Discovered = true;
      this.sound.playClueChime();
      this.showToast(`CLUE 3/3 DISCOVERED (CAM-03): DIGIT [3] = ${OVERRIDE_CODE[2]}`, 'success', 4.0);
    }

    // Update live canvas screens throttled ~10 Hz
    this.screenDrawAccum += dt;
    if (this.screenDrawAccum >= 0.1) {
      this.screenDrawAccum = 0;
      const rem = LOOP_DURATION - this.loopTime;
      drawWallClock(this.world.wallClockDisp, rem, rem <= 10);
      drawCRTMonitor(this.world.crtDisp, shutterActive, crtInWindow, this.loopTime, OVERRIDE_CODE[0]);
      drawCameraMonitor(this.world.camDisp, breakerActive, OVERRIDE_CODE[2]);
      drawPodStatusScreen(this.world.podDisp, coolantActive, this.keypadUnlocked, clampActive);
    }

    this.updateRaycastPrompt();
    this.sound.updateAmbient(this.loopTime, true);
  }

  private updatePlayerMovement(dt: number) {
    if (this.tabletOpen || this.keypadOpen) return;

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = new THREE.Vector3();

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) wish.add(forward);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) wish.sub(forward);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) wish.add(right);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) wish.sub(right);
    if (Math.abs(this.virtualMoveY) > 0.04) wish.addScaledVector(forward, this.virtualMoveY);
    if (Math.abs(this.virtualMoveX) > 0.04) wish.addScaledVector(right, this.virtualMoveX);
    if (wish.lengthSq() > 1) wish.normalize();

    const sprint =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint ? 5.1 : 3.65;
    this.playerVel.x = THREE.MathUtils.lerp(this.playerVel.x, wish.x * sprint, dt * 10);
    this.playerVel.z = THREE.MathUtils.lerp(this.playerVel.z, wish.z * sprint, dt * 10);

    const nextX = this.playerPos.x + this.playerVel.x * dt;
    if (!this.collidesAt(nextX, this.playerPos.z)) this.playerPos.x = nextX;
    const nextZ = this.playerPos.z + this.playerVel.z * dt;
    if (!this.collidesAt(this.playerPos.x, nextZ)) this.playerPos.z = nextZ;

    const speed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (speed > 0.65) {
      this.sound.stepFootstep(speed);
    }

    const bob = speed > 0.4 ? Math.sin(this.elapsedGlobal * 9.5) * 0.032 * Math.min(1, speed / 3.8) : 0;
    this.camera.position.set(this.playerPos.x, EYE_HEIGHT + bob, this.playerPos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  private collidesAt(x: number, z: number): boolean {
    for (const c of this.world.colliders) {
      if (!c.enabled) continue;
      if (
        x + PLAYER_RADIUS > c.minX &&
        x - PLAYER_RADIUS < c.maxX &&
        z + PLAYER_RADIUS > c.minZ &&
        z - PLAYER_RADIUS < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private updateEchoPlayback(dt: number) {
    for (let i = 0; i < 3; i++) {
      const rec = this.echoRecordings[i];
      const rig = this.echoRigs[i];
      if (!rec || rec.frames.length < 2) {
        rig.setActive(false);
        continue;
      }

      if (this.loopTime > rec.duration + 0.5) {
        rig.setActive(false);
        continue;
      }

      // Find surrounding recorded frames
      const clampedT = Math.min(this.loopTime, rec.duration);
      let idx = 0;
      while (idx < rec.frames.length - 2 && rec.frames[idx + 1].t < clampedT) {
        idx++;
      }
      const f1 = rec.frames[idx];
      const f2 = rec.frames[idx + 1];
      const alpha = f2.t > f1.t ? THREE.MathUtils.clamp((clampedT - f1.t) / (f2.t - f1.t), 0, 1) : 0;

      const ex = THREE.MathUtils.lerp(f1.x, f2.x, alpha);
      const ey = THREE.MathUtils.lerp(f1.y, f2.y, alpha);
      const ez = THREE.MathUtils.lerp(f1.z, f2.z, alpha);
      const eyaw = THREE.MathUtils.lerp(f1.yaw, f2.yaw, alpha);
      const epitch = THREE.MathUtils.lerp(f1.pitch, f2.pitch, alpha);
      const speed = Math.hypot(f2.x - f1.x, f2.z - f1.z) / Math.max(0.01, f2.t - f1.t);

      // Re-apply recorded lever / valve triggers seamlessly
      if (f1.holdingLeverB && this.leverBLatchTimer < 16.5) {
        this.leverBLatchTimer = 17.5;
      }
      if (f1.holdingBreaker && this.breakerLatchTimer < 20.5) {
        this.breakerLatchTimer = 21.5;
      }
      if (f1.holdingValve && this.coolantHoldTimer < 22.5) {
        this.coolantHoldTimer = 23.5;
      }

      // Paradox Detection: did this echo cross the bulkhead while it is closed in this loop?
      let desync = 0;
      if (
        rec.crossedBulkheadAt !== null &&
        Math.abs(this.loopTime - rec.crossedBulkheadAt) < 0.8 &&
        this.bulkheadOpenAmt < 0.55
      ) {
        desync = 1.0;
        if (!this.echoParadoxTriggered[i]) {
          this.echoParadoxTriggered[i] = true;
          this.paradoxCount++;
          this.paradoxFlash = 1.0;
          this.sound.playParadox();
          this.showToast(`PARADOX DETECTED — ${rec.label} BLOCKED AT BULKHEAD`, 'paradox', 3.4);
        }
      }

      rig.setActive(true);
      rig.updatePose(ex, ey, ez, eyaw, epitch, speed, this.elapsedGlobal + i * 1.7, desync);
      void dt;
    }
  }

  private updateRaycastPrompt() {
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    this.raycaster.far = 3.2;
    const hits = this.raycaster.intersectObjects(this.world.interactables, false);
    if (hits.length === 0) {
      this.currentPrompt = null;
      return;
    }
    const id = hits[0].object.userData.interactId as string | undefined;
    if (!id) {
      this.currentPrompt = null;
      return;
    }
    const map: Record<string, InteractPrompt> = {
      lever_b: {
        id,
        label: 'AIRLOCK LEVER B',
        hint: this.leverBLatchTimer > 0 ? `LATCHED (${this.leverBLatchTimer.toFixed(0)}s)` : '[E] ENGAGE LEVER',
      },
      breaker_lever: {
        id,
        label: 'CAM-03 BREAKER',
        hint: this.breakerLatchTimer > 0 ? `ONLINE (${this.breakerLatchTimer.toFixed(0)}s)` : '[E] POWER CAMERA',
      },
      coolant_valve: {
        id,
        label: 'COOLANT VALVE',
        hint: this.coolantHoldTimer > 0 ? `FLOW ACTIVE (${this.coolantHoldTimer.toFixed(0)}s)` : '[E] OPEN VALVE',
      },
      keypad_unlock: {
        id,
        label: 'OVERRIDE KEYPAD',
        hint: this.keypadUnlocked ? 'UNLOCKED' : '[E] ENTER 3-DIGIT CODE',
      },
      launch_pod: {
        id,
        label: 'ESCAPE POD LAUNCH',
        hint:
          this.coolantHoldTimer > 0 && this.keypadUnlocked && this.isClampPadActive()
            ? '[E] LAUNCH POD NOW!'
            : 'LOCK ALL 3 INTERLOCKS FIRST',
      },
    };
    this.currentPrompt = map[id] ?? null;
  }

  private updateRewind(dt: number) {
    this.rewindTimer += dt;
    const progress = Math.min(1, this.rewindTimer / 1.25);
    // Subtle reverse camera pull back
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, SPAWN_POS.z, dt * 4);
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, SPAWN_POS.x, dt * 4);
    if (progress >= 1) {
      this.loopNumber++;
      this.resetLoopState();
      this.phase = 'playing';
      this.showToast(`LOOP ${String(this.loopNumber).padStart(2, '0')} ACTIVE — ECHOES REPLAYING`, 'info', 3.0);
      this.pushSnapshot();
    }
  }

  private updateLaunch(dt: number) {
    this.launchTimer += dt;
    const p = Math.min(1, this.launchTimer / 3.2);
    // Smooth ascent of the escape pod + camera shake
    this.world.escapePodGroup.position.y = p * p * 12.0;
    this.camera.position.set(
      (Math.random() - 0.5) * 0.06 * (1 - p * 0.6),
      1.75 + this.world.escapePodGroup.position.y,
      -10.2
    );
    this.camera.lookAt(0, 1.9 + this.world.escapePodGroup.position.y, -13.0);
    if (p >= 1) {
      this.phase = 'escaped';
      this.pushSnapshot();
    }
  }

  private updateEscapedCamera() {
    const t = this.elapsedGlobal;
    this.camera.position.set(Math.sin(t * 0.25) * 4.5, 14.5, -6.0 + Math.cos(t * 0.25) * 2.2);
    this.camera.lookAt(0, 12.0, -10.8);
  }

  private updateAtmosphere(dt: number) {
    // Gently drift dust motes & abyss marine snow
    this.world.dustPoints.rotation.y += dt * 0.012;
    const pos = this.world.abyssParticles.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + dt * 0.38;
      if (y > 5.8) y = -1.2;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;

    // Exterior submerged beacons pulsing
    this.world.beaconLights.forEach((bulb, i) => {
      const mat = bulb.material as THREE.MeshBasicMaterial;
      const pulse = 0.6 + 0.4 * Math.sin(this.elapsedGlobal * (1.8 + i * 0.4));
      mat.opacity = pulse;
    });

    const blackout = this.phase === 'playing' && this.loopTime >= 38 && this.loopTime <= 48;
    const danger = this.phase === 'playing' && this.loopTime >= 50;

    // UV blackout sequence reveals Digit 2 on glass partition!
    this.world.controlMainLight.intensity = THREE.MathUtils.lerp(
      this.world.controlMainLight.intensity,
      blackout ? 2.0 : 20.0,
      dt * 3.8
    );
    this.world.controlAccentLight.intensity = THREE.MathUtils.lerp(
      this.world.controlAccentLight.intensity,
      blackout ? 0.8 : 9.5,
      dt * 3.8
    );
    this.world.uvLight.intensity = THREE.MathUtils.lerp(
      this.world.uvLight.intensity,
      blackout ? 14.0 : 0.0,
      dt * 5.0
    );
    this.world.uvPlaneMat.opacity = THREE.MathUtils.lerp(
      this.world.uvPlaneMat.opacity,
      blackout ? 0.96 : 0.03,
      dt * 4.5
    );

    // Emergency strobes ramp during final 10 seconds
    this.world.emergencyStrobes.forEach((s, idx) => {
      s.intensity = danger
        ? Math.max(0, Math.sin(this.elapsedGlobal * 9.0 + idx * 1.4)) * 18.0
        : blackout
          ? 2.2
          : 0;
    });
  }

  private pushSnapshot() {
    const plateAActive = this.isPadActive(this.world.plateA.x, this.world.plateA.z, this.world.plateA.radius);
    const shutterActive = this.isPadActive(this.world.shutterPad.x, this.world.shutterPad.z, this.world.shutterPad.radius);
    const clampActive = this.isClampPadActive();
    const coolantActive = this.coolantHoldTimer > 0;

    const snap: GameSnapshot = {
      phase: this.phase,
      loopNumber: this.loopNumber,
      loopTime: this.loopTime,
      loopDuration: LOOP_DURATION,
      isPointerLocked: this.isPointerLocked,
      isMuted: this.sound.getMuted(),
      sensitivity: this.sensitivity,
      quality: this.quality,
      tabletOpen: this.tabletOpen,
      keypadOpen: this.keypadOpen,
      activeEchoSlot: this.activeEchoSlot,
      echoes: [0, 1, 2].map((idx) => {
        const slotIndex = idx as 0 | 1 | 2;
        const rec = this.echoRecordings[slotIndex];
        return {
          slotIndex,
          color: SLOT_COLORS[slotIndex],
          label: ECHO_PALETTE[SLOT_COLORS[slotIndex]].label,
          hasRecording: Boolean(rec),
          duration: rec?.duration ?? 0,
          eventCount: rec?.events.length ?? 0,
          events: rec?.events ?? [],
          locked: rec?.locked ?? false,
        };
      }),
      clues: { ...this.clues },
      puzzle: {
        plateAActive,
        leverBActive: this.leverBLatchTimer > 0,
        bulkheadOpen: this.bulkheadOpenAmt > 0.6,
        shutterPadActive: shutterActive,
        crtMonitorLive: shutterActive && this.loopTime >= 15 && this.loopTime <= 35,
        blackoutActive: this.loopTime >= 38 && this.loopTime <= 48,
        breakerActive: this.breakerLatchTimer > 0,
        camFeedLive: this.breakerLatchTimer > 0,
        coolantHeld: coolantActive,
        coolantProgress: Math.min(1, this.coolantHoldTimer / 24),
        keypadUnlocked: this.keypadUnlocked,
        clampPadActive: clampActive,
        podReady: coolantActive && this.keypadUnlocked && clampActive,
      },
      prompt: this.currentPrompt,
      toast: this.toast,
      paradoxFlash: this.paradoxFlash,
      rewindProgress: this.phase === 'rewinding' ? Math.min(1, this.rewindTimer / 1.25) : 0,
      runStats: this.runStats,
    };

    this.onSnapshot(snap);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.renderer.domElement.removeEventListener('touchstart', this.handleTouchStart);
    this.renderer.domElement.removeEventListener('touchmove', this.handleTouchMove);
    this.renderer.domElement.removeEventListener('touchend', this.handleTouchEnd);
    this.renderer.domElement.removeEventListener('touchcancel', this.handleTouchEnd);
    this.echoRigs.forEach((r) => r.dispose());
    this.world.dispose();
    this.envMap.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.sound.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
