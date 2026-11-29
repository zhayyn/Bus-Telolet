import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createInitialSimState,
  getDistanceToBusDoor,
  getNearTerminalCityId,
  getNearbyGreetTarget,
  greetNearbyNpc,
  stepSimulation,
  teleportToCity,
  togglePlayerMode,
  triggerTeloletCheck,
  type SimState,
  type VehicleInput,
} from './busPhysics';
import {
  createCuteCharacterMesh,
  createMiniBusMesh,
  type BusVisualHandle,
  type CharacterVisualHandle,
} from './busMesh';
import { buildCentralJavaWorld, type CentralJavaWorldHandle } from './centralJavaScene';
import { TeloletAudioEngine, TELOLET_PRESETS } from './teloletAudio';
import {
  CENTRAL_JAVA_CITIES,
  TELOLET_SPOTS,
  getCityById,
  getDistanceToCity,
  getNearestCity,
  groundHeightAt,
} from './worldData';
import type {
  AssistMode,
  BusConfig,
  CameraMode,
  GamePhase,
  HudSnapshot,
  RemotePlayerState,
} from './types';

export interface VirtualTouchControls {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1..1
  walkForward: number; // -1..1
  walkStrafe: number; // -1..1
  sprint: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onNotification: (text: string | null) => void;
  onLocalTelolet: (hornId: string) => void;
  onSendNetState: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    speed: number;
    steeringAngle: number;
    mode: 'driving' | 'walking';
    charX: number;
    charZ: number;
    charYaw: number;
    lightsOn: boolean;
    stroboOn: boolean;
    doorOpen: boolean;
  }) => void;
  onTogglePauseShortcut: () => void;
  onToggleMapShortcut: () => void;
  onStartFromTitleShortcut: () => void;
}

interface RemotePeerVisual {
  bus: BusVisualHandle;
  char: CharacterVisualHandle;
  curX: number;
  curY: number;
  curZ: number;
  curYaw: number;
  curCharX: number;
  curCharZ: number;
  curCharYaw: number;
  lastConfigHash: string;
}

const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private isSoftwareGl: boolean;
  private maxAniso: number;

  private world: CentralJavaWorldHandle;
  private playerBus: BusVisualHandle;
  private playerChar: CharacterVisualHandle;
  private audio: TeloletAudioEngine;
  private sim: SimState;
  private callbacks: EngineCallbacks;

  private phase: GamePhase = 'title';
  private assistMode: AssistMode = 'kid';
  private cameraMode: CameraMode = 'chase';
  private garageShowcaseActive = false;

  private keysHeld = new Set<string>();
  private jumpQueued = false;
  private virtualInput: VirtualTouchControls = {
    throttle: 0,
    brake: 0,
    steer: 0,
    walkForward: 0,
    walkStrafe: 0,
    sprint: false,
  };

  // GTA-style 360-degree third-person orbit camera angles
  private walkCamYaw = Math.PI / 2;
  private walkCamPitch = 0.28;
  private orbitDragging = false;
  private orbitPointerId: number | null = null;
  private orbitLastX = 0;
  private orbitLastY = 0;

  private remotePeersSource: Map<string, RemotePlayerState> = new Map();
  private remoteVisuals = new Map<string, RemotePeerVisual>();

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private elapsedSec = 0;
  private hudEmitAccum = 0;
  private netEmitAccum = 0;
  private activeHornId: string | null = null;
  private hornVisualTimer = 0;
  private lastNotifSent: string | null = null;
  private cameraTrauma = 0;

  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, initialConfig: BusConfig, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene, Sunlit Tropical Central Java Atmosphere & Horizon Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8fd3f4);
    this.scene.fog = new THREE.FogExp2(0xa7dcf6, 0.0025);

    // Mandatory studio environment map for crisp chrome & clearcoat paint reflections on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(56, width / Math.max(1, height), 0.2, 520);

    // Warm/Cool Outdoor 3-Point Tropical Lighting Rig
    const hemi = new THREE.HemisphereLight(0xaee6ff, 0x3b6e39, 0.92);
    hemi.position.set(0, 80, 0);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d0, 1.85);
    this.sunLight.position.set(55, 85, 45);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    const d = 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.45);
    rimLight.position.set(-60, 40, -70);
    this.scene.add(rimLight);

    // Build World, Player Mini Bus, and Cute Driver Character
    this.world = buildCentralJavaWorld(this.scene, this.maxAniso);
    this.sim = createInitialSimState();
    this.audio = new TeloletAudioEngine();

    this.playerBus = createMiniBusMesh(initialConfig, this.maxAniso);
    this.scene.add(this.playerBus.root);

    this.playerChar = createCuteCharacterMesh({
      shirtColor: '#f59e0b',
      pantsColor: '#1d4ed8',
      hatColor: '#dc2626',
      scale: 0.95,
    });
    this.playerChar.root.visible = false;
    this.scene.add(this.playerChar.root);

    // Place initial meshes & camera immediately
    this.syncLocalVisuals(0.016);
    this.camera.position.set(this.sim.busX + 10, this.sim.busY + 4.8, this.sim.busZ + 9);
    _currentLookAt.set(this.sim.busX, this.sim.busY + 1.8, this.sim.busZ);
    this.camera.lookAt(_currentLookAt);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind listeners (including GTA-style 360 orbit camera drag on canvas)
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.addEventListener('pointerdown', this.handleCanvasPointerDown);
    window.addEventListener('pointermove', this.handleCanvasPointerMove);
    window.addEventListener('pointerup', this.handleCanvasPointerUp);
    window.addEventListener('pointercancel', this.handleCanvasPointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Push initial HUD snapshot
    this.emitHudSnapshot();

    // Start loop
    this.lastTimeMs = performance.now();
    this.tick();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private handleWindowBlur = (): void => {
    this.keysHeld.clear();
    this.orbitDragging = false;
    this.orbitPointerId = null;
    this.virtualInput.throttle = 0;
    this.virtualInput.brake = 0;
    this.virtualInput.steer = 0;
    this.virtualInput.walkForward = 0;
    this.virtualInput.walkStrafe = 0;
    this.virtualInput.sprint = false;
  };

  private handleCanvasPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing' || this.garageShowcaseActive) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.orbitDragging = true;
    this.orbitPointerId = e.pointerId;
    this.orbitLastX = e.clientX;
    this.orbitLastY = e.clientY;
  };

  private handleCanvasPointerMove = (e: PointerEvent): void => {
    if (!this.orbitDragging || this.orbitPointerId !== e.pointerId) return;
    const dx = e.clientX - this.orbitLastX;
    const dy = e.clientY - this.orbitLastY;
    this.orbitLastX = e.clientX;
    this.orbitLastY = e.clientY;

    if (this.sim.mode === 'walking') {
      this.walkCamYaw -= dx * 0.0075;
      this.walkCamPitch = Math.max(0.06, Math.min(0.82, this.walkCamPitch + dy * 0.005));
    }
  };

  private handleCanvasPointerUp = (e: PointerEvent): void => {
    if (this.orbitPointerId === e.pointerId) {
      this.orbitDragging = false;
      this.orbitPointerId = null;
    }
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.handleWindowBlur();
    }
  };

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.isTypingInInput(e.target)) return;

    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.callbacks.onStartFromTitleShortcut();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      this.callbacks.onTogglePauseShortcut();
      return;
    }

    if (this.phase !== 'playing') return;

    const wasHeld = this.keysHeld.has(code);
    this.keysHeld.add(code);

    if (!wasHeld) {
      if (code === 'KeyE') {
        this.toggleWalkMode();
      } else if (code === 'KeyH') {
        this.triggerTelolet('basuri_v3');
      } else if (code === 'Digit1') {
        this.triggerTelolet(TELOLET_PRESETS[0].id);
      } else if (code === 'Digit2') {
        this.triggerTelolet(TELOLET_PRESETS[1].id);
      } else if (code === 'Digit3') {
        this.triggerTelolet(TELOLET_PRESETS[2].id);
      } else if (code === 'Digit4') {
        this.triggerTelolet(TELOLET_PRESETS[3].id);
      } else if (code === 'Digit5') {
        this.triggerTelolet(TELOLET_PRESETS[4].id);
      } else if (code === 'Digit6') {
        this.triggerTelolet(TELOLET_PRESETS[5].id);
      } else if (code === 'KeyL') {
        this.toggleLights();
      } else if (code === 'KeyF') {
        this.toggleStrobo();
      } else if (code === 'KeyO') {
        this.toggleDoor();
      } else if (code === 'KeyC') {
        this.cycleCameraMode();
      } else if (code === 'KeyM') {
        this.callbacks.onToggleMapShortcut();
      } else if (code === 'KeyG' && this.sim.mode === 'walking') {
        this.triggerCharacterGreet();
      } else if (code === 'Space' && this.sim.mode === 'walking') {
        this.jumpQueued = true;
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  // --- Public Control API for React UI ---

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase === 'playing') {
      this.keysHeld.clear();
    }
    if (phase !== 'playing') {
      this.audio.updateEngineHum(0, false, true);
    }
  }

  public setAssistMode(mode: AssistMode): void {
    this.assistMode = mode;
  }

  public setGarageShowcase(active: boolean): void {
    const changed = this.garageShowcaseActive !== active;
    this.garageShowcaseActive = active;
    if (changed) {
      this.snapCameraNow();
    }
  }

  public setVirtualInput(partial: Partial<VirtualTouchControls>): void {
    Object.assign(this.virtualInput, partial);
  }

  public queueCharacterJump(): void {
    if (this.sim.mode === 'walking') {
      this.jumpQueued = true;
    }
  }

  public triggerCharacterWave(): void {
    this.triggerCharacterGreet();
  }

  public triggerCharacterGreet(): void {
    const res = greetNearbyNpc(this.sim);
    if (res.bonusCoins > 0) {
      this.audio.playCoinChime();
      this.world.particles.emitBurst(this.sim.charX, this.sim.charY + 1.8, this.sim.charZ, 12, 0xfde047);
    }
    this.emitHudSnapshot();
  }

  public updateBusConfig(config: BusConfig): void {
    this.playerBus.updateConfig(config);
  }

  public setRemotePeersSource(peers: Map<string, RemotePlayerState>): void {
    this.remotePeersSource = peers;
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public toggleLights(): void {
    this.sim.lightsOn = !this.sim.lightsOn;
    this.emitHudSnapshot();
  }

  public toggleStrobo(): void {
    this.sim.stroboOn = !this.sim.stroboOn;
    this.emitHudSnapshot();
  }

  public toggleDoor(): void {
    this.sim.doorOpen = !this.sim.doorOpen;
    this.emitHudSnapshot();
  }

  public toggleWipers(): void {
    this.sim.wipersOn = !this.sim.wipersOn;
    this.emitHudSnapshot();
  }

  public toggleHazard(): void {
    this.sim.hazardOn = !this.sim.hazardOn;
    if (this.sim.hazardOn) this.sim.turnSignal = 0;
    this.emitHudSnapshot();
  }

  public setTurnSignal(dir: -1 | 0 | 1): void {
    this.sim.turnSignal = this.sim.turnSignal === dir ? 0 : dir;
    if (this.sim.turnSignal !== 0) this.sim.hazardOn = false;
    this.emitHudSnapshot();
  }

  public cycleCameraMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'cockpit', 'cinematic'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    return this.cameraMode;
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public toggleWalkMode(): void {
    const res = togglePlayerMode(this.sim);
    if (res.changed) {
      if (this.sim.mode === 'walking') {
        this.walkCamYaw = this.sim.busYaw;
        this.walkCamPitch = 0.28;
      }
      this.syncLocalVisuals(0.016);
      this.snapCameraNow();
    }
    this.emitHudSnapshot();
  }

  public setTargetCity(cityId: string): void {
    const city = getCityById(cityId);
    this.sim.targetCityId = city.id;
    this.sim.mission.toCityId = city.id;
    this.sim.lastNotification = `GPS diarahkan ke ${city.name} (${city.landmarkName})`;
    this.sim.notificationTimer = 2.6;
    this.emitHudSnapshot();
  }

  public teleportToCityId(cityId: string): void {
    teleportToCity(this.sim, cityId);
    this.syncLocalVisuals(0.016);
    this.snapCameraNow();
    this.emitHudSnapshot();
  }

  public resetRun(): void {
    this.sim = createInitialSimState();
    this.keysHeld.clear();
    this.syncLocalVisuals(0.016);
    this.snapCameraNow();
    this.emitHudSnapshot();
  }

  public triggerTelolet(presetId: string): void {
    const dur = this.audio.playTelolet(presetId, 1);
    this.activeHornId = presetId;
    this.hornVisualTimer = Math.max(1.5, dur);
    this.cameraTrauma = Math.min(0.45, this.cameraTrauma + 0.18);

    // Burst musical confetti from the roof horns!
    const preset = TELOLET_PRESETS.find((p) => p.id === presetId) ?? TELOLET_PRESETS[0];
    const colorHex = new THREE.Color(preset.color).getHex();
    this.world.particles.emitBurst(this.sim.busX, this.sim.busY + 3.6, this.sim.busZ, 18, colorHex);
    this.world.triggerHunterCheers(this.sim.busX, this.sim.busZ);

    const res = triggerTeloletCheck(this.sim);
    if (res.cheeredCount > 0) {
      this.audio.playCoinChime();
    }
    this.callbacks.onLocalTelolet(presetId);
    this.emitHudSnapshot();
  }

  public playRemoteTelolet(peerId: string, hornId: string): void {
    const peer = this.remotePeersSource.get(peerId);
    let volume = 0.65;
    if (peer) {
      const dist = Math.hypot(peer.x - this.sim.busX, peer.z - this.sim.busZ);
      volume = Math.max(0.18, 1 - dist / 140);
      this.world.particles.emitBurst(peer.x, peer.y + 3.6, peer.z, 12, 0x38bdf8);
    }
    this.audio.playTelolet(hornId, volume);
  }

  public playRadioBeep(): void {
    this.audio.playRadioBeep();
  }

  // --- Loop & Updates ---

  private gatherInput(): VehicleInput {
    let throttle = this.virtualInput.throttle;
    let brake = this.virtualInput.brake;
    let steer = this.virtualInput.steer;
    let walkForward = this.virtualInput.walkForward;
    let walkStrafe = this.virtualInput.walkStrafe;

    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) {
      throttle = 1;
      walkForward = 1;
    }
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) {
      brake = 1;
      walkForward = -1;
    }
    if (this.keysHeld.has('Space') && this.sim.mode === 'driving') {
      brake = 1;
    }
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
      steer = -1;
      walkStrafe = -1;
    }
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
      steer = 1;
      walkStrafe = 1;
    }

    const sprint =
      this.virtualInput.sprint ||
      this.keysHeld.has('ShiftLeft') ||
      this.keysHeld.has('ShiftRight');

    const jumpJustPressed = this.jumpQueued;
    this.jumpQueued = false;

    return {
      throttle,
      brake,
      steer,
      walkForward,
      walkStrafe,
      walkCameraYaw: this.walkCamYaw,
      sprint,
      jumpJustPressed,
    };
  }

  private syncLocalVisuals(dt: number): void {
    this.playerBus.root.position.set(this.sim.busX, this.sim.busY, this.sim.busZ);
    this.playerBus.root.rotation.y = this.sim.busYaw;

    // Suspension pitch & roll
    this.playerBus.bodyTiltGroup.rotation.x = this.sim.pitchTilt;
    this.playerBus.bodyTiltGroup.rotation.z = this.sim.rollTilt;

    // Wheels steering & spinning
    const frontYaw = -this.sim.steeringAngle * 0.44;
    this.playerBus.frontWheelPivots.forEach((p) => {
      p.rotation.y = frontYaw;
    });
    this.playerBus.wheels.forEach((w) => {
      w.rotation.x = this.sim.wheelSpin;
    });

    // Door smooth open/close
    const targetDoorRot = this.sim.doorOpen ? -1.35 : 0;
    this.playerBus.doorPivot.rotation.y +=
      (targetDoorRot - this.playerBus.doorPivot.rotation.y) * (1 - Math.exp(-9 * dt));

    // Wipers
    if (this.sim.wipersOn) {
      const wipeAngle = Math.sin(this.elapsedSec * 5.5) * 0.65;
      this.playerBus.wiperLeft.rotation.z = wipeAngle;
      this.playerBus.wiperRight.rotation.z = wipeAngle;
    } else {
      this.playerBus.wiperLeft.rotation.z *= 0.85;
      this.playerBus.wiperRight.rotation.z *= 0.85;
    }

    // Headlights & Realistic Brake Lights
    this.playerBus.headlightMat.emissiveIntensity = this.sim.lightsOn ? 1.8 : 0.08;
    this.playerBus.taillightMat.emissiveIntensity = this.sim.isBraking
      ? 2.8
      : this.sim.speed < -0.1 || this.sim.lightsOn
        ? 1.35
        : 0.35;

    // Blinkers / Hazard
    const blinkOn = Math.floor(this.elapsedSec * 2.8) % 2 === 0;
    this.playerBus.leftSignalMat.emissiveIntensity =
      (this.sim.hazardOn || this.sim.turnSignal === -1) && blinkOn ? 2.2 : 0.08;
    this.playerBus.rightSignalMat.emissiveIntensity =
      (this.sim.hazardOn || this.sim.turnSignal === 1) && blinkOn ? 2.2 : 0.08;

    // Strobo LED animation (goes hyper-rainbow during Telolet horn!)
    const stroboActive = this.sim.stroboOn || this.hornVisualTimer > 0;
    const stroboSpeed = this.hornVisualTimer > 0 ? 18 : 7;
    this.playerBus.stroboMeshes.forEach((led, i) => {
      const mat = led.material as THREE.MeshStandardMaterial;
      if (!stroboActive) {
        mat.emissiveIntensity = 0.05;
      } else {
        const wave = Math.sin(this.elapsedSec * stroboSpeed + i * 0.9);
        mat.emissiveIntensity = wave > 0 ? 2.2 : 0.25;
        if (this.hornVisualTimer > 0) {
          mat.emissive.setHSL(((this.elapsedSec * 1.4 + i * 0.12) % 1 + 1) % 1, 0.95, 0.55);
        } else {
          mat.emissive.setHex(i < 4 ? 0xef4444 : 0x3b82f6);
        }
      }
    });

    // Driver visible inside bus when driving, outside when walking
    this.playerBus.driverMiniHead.visible = this.sim.mode === 'driving';
    this.playerChar.root.visible = this.sim.mode === 'walking';
    if (this.sim.mode === 'walking') {
      this.playerChar.root.position.set(this.sim.charX, this.sim.charY, this.sim.charZ);
      this.playerChar.root.rotation.y = this.sim.charYaw;
      const isMoving = this.sim.charSpeed > 0.25;
      this.playerChar.updateAnimation(
        this.sim.charWalkCycle,
        isMoving,
        this.sim.charWaveTimer > 0 ? 1 : 0,
        this.elapsedSec,
      );
    }

    // Keep directional sun shadow frustum centered near player
    this.sunLight.position.set(this.sim.busX + 45, this.sim.busY + 75, this.sim.busZ + 40);
    this.sunLight.target.position.set(this.sim.busX, this.sim.busY, this.sim.busZ);
  }

  private syncRemotePeers(dt: number): void {
    const activeIds = new Set(this.remotePeersSource.keys());

    // Remove departed peers
    for (const [id, vis] of this.remoteVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.bus.root);
        this.scene.remove(vis.char.root);
        vis.bus.dispose();
        this.remoteVisuals.delete(id);
      }
    }

    const lerpAlpha = 1 - Math.exp(-10 * dt);

    for (const [id, peer] of this.remotePeersSource.entries()) {
      let vis = this.remoteVisuals.get(id);
      const cfgHash = JSON.stringify(peer.config);
      if (!vis) {
        const bus = createMiniBusMesh(peer.config, this.maxAniso);
        const char = createCuteCharacterMesh({
          shirtColor: peer.config.accentColor || '#38bdf8',
          hatColor: peer.config.bodyColor || '#ef4444',
          scale: 0.95,
        });
        bus.root.position.set(peer.x, peer.y, peer.z);
        bus.root.rotation.y = peer.yaw;
        char.root.visible = peer.mode === 'walking';
        this.scene.add(bus.root, char.root);
        vis = {
          bus,
          char,
          curX: peer.x,
          curY: peer.y,
          curZ: peer.z,
          curYaw: peer.yaw,
          curCharX: peer.charX,
          curCharZ: peer.charZ,
          curCharYaw: peer.charYaw,
          lastConfigHash: cfgHash,
        };
        this.remoteVisuals.set(id, vis);
      } else if (vis.lastConfigHash !== cfgHash) {
        vis.bus.updateConfig(peer.config);
        vis.lastConfigHash = cfgHash;
      }

      vis.curX += (peer.x - vis.curX) * lerpAlpha;
      vis.curY += (peer.y - vis.curY) * lerpAlpha;
      vis.curZ += (peer.z - vis.curZ) * lerpAlpha;

      let yawDiff = peer.yaw - vis.curYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      vis.curYaw += yawDiff * lerpAlpha;

      vis.bus.root.position.set(vis.curX, vis.curY, vis.curZ);
      vis.bus.root.rotation.y = vis.curYaw;
      vis.bus.driverMiniHead.visible = peer.mode === 'driving';
      vis.bus.wheels.forEach((w) => {
        w.rotation.x += peer.speed * dt * 1.6;
      });
      vis.bus.headlightMat.emissiveIntensity = peer.lightsOn ? 1.8 : 0.1;

      vis.char.root.visible = peer.mode === 'walking';
      if (peer.mode === 'walking') {
        vis.curCharX += (peer.charX - vis.curCharX) * lerpAlpha;
        vis.curCharZ += (peer.charZ - vis.curCharZ) * lerpAlpha;
        vis.char.root.position.set(vis.curCharX, groundHeightAt(vis.curCharX, vis.curCharZ), vis.curCharZ);
        vis.char.root.rotation.y = peer.charYaw;
        vis.char.updateAnimation(this.elapsedSec * 5, false, peer.talking ? 0.7 : 0, this.elapsedSec);
      }
    }
  }

  private computeDesiredCamera(): void {
    if (this.garageShowcaseActive) {
      const ang = this.sim.busYaw + 0.68 + Math.sin(this.elapsedSec * 0.45) * 0.22;
      _desiredCamPos.set(
        this.sim.busX + Math.sin(ang) * 12.2,
        this.sim.busY + 3.8,
        this.sim.busZ + Math.cos(ang) * 12.2,
      );
      // Aim slightly below bus midpoint so the entire Mini Bus sits cleanly in the upper 50% above the Garage drawer
      _desiredLookAt.set(this.sim.busX, this.sim.busY + 0.2, this.sim.busZ);
      return;
    }

    if (this.phase === 'title') {
      const orbitAngle = -0.58 + Math.sin(this.elapsedSec * 0.28) * 0.36;
      const radius = 11.8;
      _desiredCamPos.set(
        this.sim.busX + Math.sin(this.sim.busYaw + orbitAngle) * radius,
        this.sim.busY + 4.1 + Math.sin(this.elapsedSec * 0.45) * 0.35,
        this.sim.busZ + Math.cos(this.sim.busYaw + orbitAngle) * radius,
      );
      _desiredLookAt.set(this.sim.busX + 1.2, this.sim.busY + 1.9, this.sim.busZ);
      return;
    }

    if (this.sim.mode === 'walking') {
      // GTA-style 360-degree third-person orbit camera around the character
      const dist = 5.8;
      const horiz = Math.cos(this.walkCamPitch) * dist;
      const vert = Math.sin(this.walkCamPitch) * dist + 1.45;
      _desiredCamPos.set(
        this.sim.charX - Math.sin(this.walkCamYaw) * horiz,
        this.sim.charY + vert,
        this.sim.charZ - Math.cos(this.walkCamYaw) * horiz,
      );
      _desiredLookAt.set(
        this.sim.charX + Math.sin(this.walkCamYaw) * 1.4,
        this.sim.charY + 1.35,
        this.sim.charZ + Math.cos(this.walkCamYaw) * 1.4,
      );
      return;
    }

    if (this.cameraMode === 'cockpit') {
      const fwdX = Math.sin(this.sim.busYaw);
      const fwdZ = Math.cos(this.sim.busYaw);
      const rightX = -fwdZ;
      const rightZ = fwdX;
      _desiredCamPos.set(
        this.sim.busX + fwdX * 2.55 - rightX * 0.52,
        this.sim.busY + 2.48,
        this.sim.busZ + fwdZ * 2.55 - rightZ * 0.52,
      );
      _desiredLookAt.set(
        this.sim.busX + fwdX * 18,
        this.sim.busY + 2.1,
        this.sim.busZ + fwdZ * 18,
      );
      return;
    }

    if (this.cameraMode === 'cinematic') {
      const sideAng = this.sim.busYaw - 2.45;
      _desiredCamPos.set(
        this.sim.busX + Math.sin(sideAng) * 14.5,
        this.sim.busY + 7.2,
        this.sim.busZ + Math.cos(sideAng) * 14.5,
      );
      _desiredLookAt.set(this.sim.busX, this.sim.busY + 2.0, this.sim.busZ);
      return;
    }

    // Responsive Chase Cam behind the Mini Bus framed nicely above bottom controls
    const speedExtra = Math.min(2.8, Math.abs(this.sim.speed) * 0.1);
    const dist = 12.8 + speedExtra;
    _desiredCamPos.set(
      this.sim.busX - Math.sin(this.sim.busYaw) * dist,
      this.sim.busY + 5.6 + speedExtra * 0.25,
      this.sim.busZ - Math.cos(this.sim.busYaw) * dist,
    );
    _desiredLookAt.set(
      this.sim.busX + Math.sin(this.sim.busYaw) * 5.2,
      this.sim.busY + 2.15,
      this.sim.busZ + Math.cos(this.sim.busYaw) * 5.2,
    );
  }

  private snapCameraNow(): void {
    this.computeDesiredCamera();
    const camGround = groundHeightAt(_desiredCamPos.x, _desiredCamPos.z) + 1.2;
    if (_desiredCamPos.y < camGround) _desiredCamPos.y = camGround;
    this.camera.position.copy(_desiredCamPos);
    _currentLookAt.copy(_desiredLookAt);
    this.camera.lookAt(_currentLookAt);
  }

  private updateCamera(dt: number): void {
    this.computeDesiredCamera();

    const camGround = groundHeightAt(_desiredCamPos.x, _desiredCamPos.z) + 1.2;
    if (_desiredCamPos.y < camGround) _desiredCamPos.y = camGround;

    const camDamp =
      this.cameraMode === 'cockpit'
        ? 1 - Math.exp(-18 * dt)
        : this.garageShowcaseActive
          ? 1 - Math.exp(-10 * dt)
          : 1 - Math.exp(-6.5 * dt);

    this.camera.position.lerp(_desiredCamPos, camDamp);
    _currentLookAt.lerp(_desiredLookAt, camDamp);

    if (this.phase === 'playing' && !this.garageShowcaseActive && this.cameraTrauma > 0.001) {
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.4);
      const shake = this.cameraTrauma * this.cameraTrauma * 0.35;
      this.camera.position.x += Math.sin(this.elapsedSec * 52) * shake;
      this.camera.position.y += Math.cos(this.elapsedSec * 47) * shake;
    }

    this.camera.lookAt(_currentLookAt);
  }

  private emitHudSnapshot(): void {
    const { city: nearest } = getNearestCity(this.sim.busX, this.sim.busZ);
    const target = getCityById(this.sim.targetCityId);
    const distToTarget = getDistanceToCity(this.sim.busX, this.sim.busZ, target.id);
    const speedKmh = Math.round(Math.abs(this.sim.speed) * 3.6);
    const gear: 'P' | 'R' | 'D' =
      Math.abs(this.sim.speed) < 0.2 ? 'P' : this.sim.speed < 0 ? 'R' : 'D';

    let nearbyHunterCount = 0;
    for (const spot of TELOLET_SPOTS) {
      if (Math.hypot(this.sim.busX - spot.x, this.sim.busZ - spot.z) <= 28) {
        nearbyHunterCount += 1;
      }
    }

    const snapshot: HudSnapshot = {
      speedKmh,
      gear,
      mode: this.sim.mode,
      nearestCityId: nearest.id,
      nearestCityName: nearest.name,
      targetCityId: target.id,
      targetCityName: target.name,
      distanceToTargetM: Math.round(distToTarget),
      headingDeg: Math.round((((this.sim.busYaw * 180) / Math.PI) % 360 + 360) % 360),
      busX: this.sim.busX,
      busZ: this.sim.busZ,
      busYaw: this.sim.busYaw,
      charX: this.sim.charX,
      charZ: this.sim.charZ,
      lightsOn: this.sim.lightsOn,
      stroboOn: this.sim.stroboOn,
      doorOpen: this.sim.doorOpen,
      wipersOn: this.sim.wipersOn,
      hazardOn: this.sim.hazardOn,
      turnSignal: this.sim.turnSignal,
      activeHornId: this.hornVisualTimer > 0 ? this.activeHornId : null,
      coins: this.sim.coins,
      teloletCheers: this.sim.teloletCheers,
      nearTerminalCityId: getNearTerminalCityId(this.sim),
      mission: { ...this.sim.mission },
      steeringAngle: this.sim.steeringAngle,
      nearbyHunterCount,
      distToBusM: Math.round(getDistanceToBusDoor(this.sim)),
      canBoardBus: this.sim.mode === 'walking' && getDistanceToBusDoor(this.sim) <= 8.5,
      isBraking: this.sim.isBraking,
      isSprinting: this.sim.charSprinting,
      nearbyGreetLabel: getNearbyGreetTarget(this.sim)?.label ?? null,
    };

    this.callbacks.onHudUpdate(snapshot);

    if (this.sim.lastNotification !== this.lastNotifSent) {
      this.lastNotifSent = this.sim.lastNotification;
      this.callbacks.onNotification(this.sim.lastNotification);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimeMs) / 1000);
    this.lastTimeMs = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.phase !== 'paused') {
      this.elapsedSec += dt;

      if (this.hornVisualTimer > 0) {
        this.hornVisualTimer = Math.max(0, this.hornVisualTimer - dt);
        if (this.hornVisualTimer === 0) this.activeHornId = null;
      }

      if (this.phase === 'playing') {
        const input = this.gatherInput();
        stepSimulation(this.sim, input, this.assistMode, dt);
        this.audio.updateEngineHum(Math.abs(this.sim.speed) * 3.6, this.sim.mode === 'driving', false);
      }

      this.syncLocalVisuals(dt);
      this.syncRemotePeers(dt);
      this.world.updateWorld(dt, this.elapsedSec, this.sim.targetCityId);
      this.updateCamera(dt);

      // Throttled HUD updates (~10Hz) so React never reconciles at 60Hz
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.1) {
        this.hudEmitAccum = 0;
        this.emitHudSnapshot();
      }

      // Throttled WebSocket state broadcast (~10Hz)
      this.netEmitAccum += dt;
      if (this.netEmitAccum >= 0.1 && this.phase === 'playing') {
        this.netEmitAccum = 0;
        this.callbacks.onSendNetState({
          x: this.sim.busX,
          y: this.sim.busY,
          z: this.sim.busZ,
          yaw: this.sim.busYaw,
          speed: this.sim.speed,
          steeringAngle: this.sim.steeringAngle,
          mode: this.sim.mode,
          charX: this.sim.charX,
          charZ: this.sim.charZ,
          charYaw: this.sim.charYaw,
          lightsOn: this.sim.lightsOn,
          stroboOn: this.sim.stroboOn,
          doorOpen: this.sim.doorOpen,
        });
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    window.removeEventListener('pointermove', this.handleCanvasPointerMove);
    window.removeEventListener('pointerup', this.handleCanvasPointerUp);
    window.removeEventListener('pointercancel', this.handleCanvasPointerUp);
    this.resizeObserver?.disconnect();

    this.playerBus.dispose();
    for (const vis of this.remoteVisuals.values()) {
      vis.bus.dispose();
    }
    this.remoteVisuals.clear();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export { CENTRAL_JAVA_CITIES };
