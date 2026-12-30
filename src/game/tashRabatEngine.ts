import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameMode, GraphicsQuality, QUALITY_PRESETS } from './types';
import { DEFAULT_EXPOSURE, EYE_HEIGHT_CROUCH, EYE_HEIGHT_STAND, clampDt } from './rules';
import {
  TASH_CROUCH_SPEED,
  TASH_HEARTH_POS,
  TASH_HIDING_SPOTS,
  TASH_MAIN_DOOR_POS,
  TASH_PIT_FLOOR_Y,
  TASH_PIT_HALF_SIZE,
  TASH_PIT_POS,
  TASH_RUN_SPEED,
  TASH_SPAWN,
  TASH_WALK_SPEED,
  TASH_WELL_OUTER_RADIUS,
  TASH_WELL_POS,
  TashFloorType,
  TashHidingSpot,
  getFloorAtWorld,
  getRoomAtWorld,
  getRoomCenterWorld,
  resolveTashRabatMove,
} from './tashRabatMap';
import {
  SHARD_NAMES,
  TUNDUK_HEARTH_TAKE_DURATION,
  TUNDUK_TOTAL_SHARDS,
  TUNDUK_WELL_PULL_DURATION,
  TashInteractPrompt,
  TashObjectiveState,
  TundukShardId,
  collectShard,
  countShardsFound,
  countShardsInserted,
  createInitialObjectiveState,
  getCarriedShards,
  getJezSpeedMultiplier,
  insertNextCarriedShard,
} from './tashRabatItems';
import { createBuranaTextures, BuranaTexturePack } from './textures';
import { buildTashRabatWorld, TashRabatWorld } from './tashRabatWorld';
import { JezAnimState, JezTyrmakRig, createJezTyrmakModel } from './jezTyrmakModel';
import { JezAiState, JezAiStateData, createInitialJezState, stepJezAI } from './jezTyrmakAI';
import { TashRabatAudioEngine } from './tashRabatAudio';
import { TashScareDirector } from './tashRabatScares';
import { safeRequestPointerLock } from './pointerLock';

export interface TashRabatHudSnapshot {
  mode: GameMode;
  roomId: string | null;
  roomNumber: number | null;
  roomNameRu: string;
  roomNameKy: string;
  floor: TashFloorType;
  flashlightOn: boolean;
  crouching: boolean;
  blockedByLowDoor: boolean;
  underLowDoor: boolean;
  pointerLocked: boolean;
  muted: boolean;
  isSoftwareGl: boolean;
  // Part 2 objective & interaction state
  shards: Record<TundukShardId, 'world' | 'carried' | 'inserted'>;
  shardsFound: number;
  shardsInserted: number;
  jezSpeedMultiplier: number;
  inPit: boolean;
  pullingWell: boolean;
  doorOpen: boolean;
  elapsedSec: number;
  prompt: TashInteractPrompt | null;
  toastRu: string | null;
  toastKy: string | null;
  // Part 3: Jez Tyrmak & Hiding
  hiding: boolean;
  jezDist: number;
  jezState: JezAiState;
  screamerActive: boolean;
  screamerFlash: number;
  timesHidden: number;
  // Part 4: Scary moments HUD cue
  clawsSlitActive: boolean;
}

export interface TashRabatEngineCallbacks {
  onHudUpdate: (snap: TashRabatHudSnapshot) => void;
  onModeChange: (mode: GameMode) => void;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class TashRabatEngine {
  private container: HTMLElement;
  private callbacks: TashRabatEngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: BuranaTexturePack;
  private world: TashRabatWorld;
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private resizeObserver: ResizeObserver;

  private frameId = 0;
  private lastFrameMs = 0;
  private disposed = false;
  private elapsed = 0;
  private runElapsedSec = 0;
  private hudAccum = 0;
  private footstepAccum = 0;
  private ropeCreakAccum = 0;

  // Player state
  private mode: GameMode = 'title';
  private quality: GraphicsQuality = 'medium';
  private playerX = TASH_SPAWN.x;
  private playerZ = TASH_SPAWN.z;
  private visualY = EYE_HEIGHT_STAND;
  private playerYaw = 0; // Facing North (-Z) down central corridor toward Hearth 15
  private playerPitch = -0.05;
  private crouching = false;
  private blockedByLowDoor = false;
  private underLowDoor = false;
  private flashlightOn = true;
  private exposure = DEFAULT_EXPOSURE;
  private walkBobPhase = 0;
  private inPit = false;
  private pullingWell = false;
  private wellLeanFactor = 0;
  private wellScareFiredThisPull = false;
  private darknessFactor = 0; // 0 = normal night mood, 1 = pitch-black zindan pit
  private pitReturnPos = { x: TASH_PIT_POS.x + 1.45, z: TASH_PIT_POS.z };

  // Part 2 Objective state
  private objective: TashObjectiveState;
  private activePrompt: TashInteractPrompt | null = null;
  private toastRu: string | null = null;
  private toastKy: string | null = null;
  private toastTimer = 0;
  private dawnSoundPlayed = false;

  // Part 3: Jez Tyrmak & Hiding state
  private jezRig: JezTyrmakRig;
  private jez: JezAiStateData;
  private hidingSpot: TashHidingSpot | null = null;
  private hideBaseYaw = 0;
  private timesHidden = 0;
  private noiseEvent: { x: number; z: number; radius: number } | null = null;
  private clawScrapeAccum = 0;
  private heartbeatAccum = 0;
  private screamerActive = false;
  private screamerTimer = 0;
  private screamerFlash = 0;
  private readonly hideDoorOpenMap = new Map<string, number>();

  // Part 4: Spatial audio & rare non-repeating scares
  private audio: TashRabatAudioEngine;
  private scares = new TashScareDirector();
  private stoppedDuration = 0;
  private lastLampSnuffed = -1;
  private muted = false;

  // Input
  private keys = new Set<string>();
  private interactPressedThisTick = false;
  private virtualInteractHeld = false;
  private pointerLocked = false;
  private lastPointerLockExitMs = 0;
  private touchControlsEnabled = false;
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private virtualSprint = false;
  private touchDragActive = false;
  private lastTouchX = 0;
  private lastTouchY = 0;

  // Reusable vectors (zero GC in loop)
  private readonly _fwd = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialQuality: GraphicsQuality,
    initialMuted: boolean,
    initialExposure: number,
    callbacks: TashRabatEngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.quality = initialQuality;
    this.muted = initialMuted;
    this.audio = new TashRabatAudioEngine(initialMuted);
    this.exposure = Math.max(0.5, Math.min(2.0, initialExposure));
    this.isSoftwareGl = detectSoftwareGl();
    this.objective = createInitialObjectiveState();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const preset = QUALITY_PRESETS[initialQuality];
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap)
    );
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.exposure;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && preset.enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#060c18');
    this.scene.fog = new THREE.Fog(0x070e1b, 2.2, 13.5);

    if (!this.isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environmentIntensity = 0.24;
      pmrem.dispose();
    }

    this.camera = new THREE.PerspectiveCamera(68, width / height, 0.08, 45);
    this.camera.rotation.order = 'YXZ';

    this.ambientLight = new THREE.AmbientLight(0x4f71a1, 0.28);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x6388ba, 0x202a38, 0.34);
    this.scene.add(this.hemiLight);

    this.flashlight = new THREE.SpotLight(0xffebd0, 32.0, 20, Math.PI / 4.4, 0.86, 1.1);
    this.flashlight.castShadow = !this.isSoftwareGl && preset.enableShadows;
    this.flashlight.shadow.mapSize.set(512, 512);
    this.flashlight.shadow.bias = -0.0008;
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    this.textures = createBuranaTextures(this.renderer);
    this.world = buildTashRabatWorld(
      this.textures,
      !this.isSoftwareGl && preset.enableShadows,
      !this.isSoftwareGl
    );
    this.scene.add(this.world.group);

    this.jezRig = createJezTyrmakModel(this.textures);
    this.jez = createInitialJezState(true);
    this.jezRig.root.position.set(this.jez.x, 0, this.jez.z);
    this.jezRig.root.rotation.y = this.jez.yaw;
    this.scene.add(this.jezRig.root);

    this.syncObjectiveVisuals();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.bindEvents();
    this.syncCameraAndFlashlight();
    this.emitHud();

    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }


  private showToast(ru: string, ky: string, seconds = 3.2): void {
    this.toastRu = ru;
    this.toastKy = ky;
    this.toastTimer = seconds;
    this.emitHud();
  }

  private syncShardVisualsOnly(): void {
    const statuses: Record<TundukShardId, 'world' | 'carried' | 'inserted'> = {
      cell: this.objective.shards.cell.status,
      well: this.objective.shards.well.status,
      pit: this.objective.shards.pit.status,
      hearth: this.objective.shards.hearth.status,
    };
    this.world.setShardStates(
      statuses,
      this.objective.wellPullProgress,
      this.objective.doorOpenProgress,
      this.objective.dawnIntensity,
      false // Shard 4 is carried directly on Jez Tyrmak's belt in Part 3!
    );
    this.jezRig.setBeltShardVisible(this.objective.shards.hearth.status === 'world');
  }

  private syncObjectiveVisuals(): void {
    this.world.setCellShardPosition(this.objective.cellSpot);
    this.syncShardVisualsOnly();
  }

  private handleResize(): void {
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Escape') {
      if (this.mode === 'playing') {
        this.setMode('paused');
      } else if (this.mode === 'paused') {
        this.setMode('playing');
      }
      return;
    }
    if (this.mode !== 'playing') return;

    if (e.code === 'KeyE' && !e.repeat) {
      this.interactPressedThisTick = true;
    }
    this.keys.add(e.code);

    if (e.code === 'KeyF' && !e.repeat) {
      this.toggleFlashlight();
    }
    if ((e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') && !e.repeat) {
      if (e.code === 'KeyC') {
        this.toggleCrouch();
      } else {
        this.crouching = true;
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
      if (!this.underLowDoor) {
        this.crouching = false;
      }
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.mode !== 'playing' || this.pullingWell) return;
    if (this.pointerLocked) {
      this.applyLookDelta(e.movementX, e.movementY, 0.0022);
    } else if (this.touchDragActive) {
      const dx = e.clientX - this.lastTouchX;
      const dy = e.clientY - this.lastTouchY;
      this.lastTouchX = e.clientX;
      this.lastTouchY = e.clientY;
      this.applyLookDelta(dx, dy, 0.0038);
    }
  };

  private onPointerLockChange = () => {
    const wasLocked = this.pointerLocked;
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (wasLocked && !this.pointerLocked) {
      this.lastPointerLockExitMs = performance.now();
    }
    this.emitHud();
  };

  private onCanvasMouseDown = (e: MouseEvent) => {
    if (this.mode !== 'playing' || this.touchControlsEnabled) return;
    this.audio.unlock();
    if (!this.pointerLocked && e.button === 0) {
      this.touchDragActive = true;
      this.lastTouchX = e.clientX;
      this.lastTouchY = e.clientY;
      safeRequestPointerLock(this.renderer.domElement, this.lastPointerLockExitMs);
    }
  };

  private onWindowMouseUp = () => {
    this.touchDragActive = false;
  };

  private onWindowBlur = () => {
    this.keys.clear();
    this.virtualInteractHeld = false;
    this.pullingWell = false;
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onWindowMouseUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('mousedown', this.onCanvasMouseDown);
  }

  public startNewRun(requestLock = true, spawnRoomParam?: string | null): void {
    this.audio.unlock();
    this.keys.clear();
    this.interactPressedThisTick = false;
    this.virtualInteractHeld = false;
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.virtualSprint = false;
    this.crouching = false;
    this.blockedByLowDoor = false;
    this.underLowDoor = false;
    this.flashlightOn = true;
    this.inPit = false;
    this.pullingWell = false;
    this.wellLeanFactor = 0;
    this.wellScareFiredThisPull = false;
    this.darknessFactor = 0;
    this.runElapsedSec = 0;
    this.dawnSoundPlayed = false;
    this.toastRu = null;
    this.toastKy = null;
    this.toastTimer = 0;
    this.visualY = EYE_HEIGHT_STAND;
    this.hidingSpot = null;
    this.timesHidden = 0;
    this.screamerActive = false;
    this.screamerTimer = 0;
    this.screamerFlash = 0;
    this.noiseEvent = null;
    this.stoppedDuration = 0;
    this.lastLampSnuffed = -1;
    this.scares.reset();
    this.world.setSconceBlackoutProgress(0, false);
    this.world.setWellSecondFaceOpacity(0);
    this.world.setBeshikRocking(false, 0);
    this.world.setTravelersVisible(5);
    this.world.setScratchMarksVisible(false);
    for (const spot of TASH_HIDING_SPOTS) {
      this.hideDoorOpenMap.set(spot.id, 0);
      this.world.setHidingDoorOpen(spot.id, 0);
    }

    // Fresh randomized placement for Shard 1 each run
    this.objective = createInitialObjectiveState();
    this.jez = createInitialJezState(true);
    this.jezRig.root.position.set(this.jez.x, 0, this.jez.z);
    this.jezRig.root.rotation.y = this.jez.yaw;
    this.syncObjectiveVisuals();

    // Optional query-param teleport for fast landmark verification
    if (spawnRoomParam === '15') {
      const c = getRoomCenterWorld('hall_15');
      this.playerX = c.x;
      this.playerZ = TASH_HEARTH_POS.z + 3.4;
      this.playerYaw = 0;
      this.playerPitch = 0.14;
    } else if (spawnRoomParam === '15_up') {
      const c = getRoomCenterWorld('hall_15');
      this.playerX = c.x;
      this.playerZ = TASH_HEARTH_POS.z + 3.2;
      this.playerYaw = 0;
      this.playerPitch = 0.72;
    } else if (spawnRoomParam === '25') {
      this.playerX = TASH_WELL_POS.x + 1.4;
      this.playerZ = TASH_WELL_POS.z;
      this.playerYaw = Math.PI / 2;
      this.playerPitch = -0.52;
    } else if (spawnRoomParam === '20') {
      this.playerX = TASH_PIT_POS.x + 1.48;
      this.playerZ = TASH_PIT_POS.z;
      this.playerYaw = Math.PI / 2;
      this.playerPitch = -0.62;
    } else if (spawnRoomParam === '17') {
      const c = getRoomCenterWorld('gallery_17');
      this.playerX = c.x;
      this.playerZ = c.z + 4.0;
      this.playerYaw = 0;
      this.playerPitch = -0.05;
    } else if (spawnRoomParam === '24') {
      const c = getRoomCenterWorld('gallery_24');
      this.playerX = c.x;
      this.playerZ = c.z + 4.0;
      this.playerYaw = 0;
      this.playerPitch = -0.05;
    } else if (spawnRoomParam === '14') {
      const c = getRoomCenterWorld('hall_14');
      this.playerX = c.x - 4.0;
      this.playerZ = c.z;
      this.playerYaw = -Math.PI / 2;
      this.playerPitch = 0.42;
    } else if (spawnRoomParam === '6') {
      const c = getRoomCenterWorld('cell_6');
      this.playerX = c.x;
      this.playerZ = c.z;
      this.playerYaw = Math.PI;
      this.playerPitch = -0.08;
    } else if (spawnRoomParam === 'door') {
      this.playerX = TASH_MAIN_DOOR_POS.x;
      this.playerZ = TASH_MAIN_DOOR_POS.z - 2.05;
      this.playerYaw = Math.PI; // facing South (+Z) toward main door
      this.playerPitch = -0.05;
    } else if (spawnRoomParam === 'cellShard') {
      this.playerX = this.objective.cellSpot.x;
      this.playerZ = this.objective.cellSpot.z + (this.objective.cellSpot.z > 0 ? -1.05 : 1.05);
      this.playerYaw = this.objective.cellSpot.z > 0 ? Math.PI : 0;
      this.playerPitch = -0.4;
    } else {
      this.playerX = TASH_SPAWN.x;
      this.playerZ = TASH_SPAWN.z;
      this.playerYaw = 0;
      this.playerPitch = -0.05;
    }

    this.mode = 'playing';
    this.callbacks.onModeChange('playing');
    if (requestLock && !this.touchControlsEnabled) {
      safeRequestPointerLock(this.renderer.domElement, this.lastPointerLockExitMs);
    }
    this.syncCameraAndFlashlight();
    this.emitHud();
  }

  public setMode(next: GameMode): void {
    this.mode = next;
    this.keys.clear();
    this.interactPressedThisTick = false;
    this.virtualInteractHeld = false;
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.virtualSprint = false;
    this.pullingWell = false;
    if (next !== 'playing' && document.pointerLockElement === this.renderer.domElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }
    this.callbacks.onModeChange(next);
    this.emitHud();
  }

  public setExposure(val: number): void {
    this.exposure = Math.max(0.5, Math.min(2.0, val));
    this.renderer.toneMappingExposure = this.exposure;
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const preset = QUALITY_PRESETS[quality];
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap)
    );
    const shadows = !this.isSoftwareGl && preset.enableShadows;
    this.renderer.shadowMap.enabled = shadows;
    this.flashlight.castShadow = shadows;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.audio.setMuted(muted);
    this.emitHud();
  }

  public setTouchControlsEnabled(enabled: boolean): void {
    this.touchControlsEnabled = enabled;
  }

  public setVirtualMove(strafe: number, forward: number): void {
    this.virtualMoveX = Math.max(-1, Math.min(1, strafe));
    this.virtualMoveZ = Math.max(-1, Math.min(1, forward));
  }

  public setVirtualSprint(sprinting: boolean): void {
    this.virtualSprint = sprinting;
  }

  public setVirtualInteract(held: boolean): void {
    if (held && !this.virtualInteractHeld) {
      this.interactPressedThisTick = true;
    }
    this.virtualInteractHeld = held;
  }

  public applyLookDelta(dx: number, dy: number, sensitivity = 0.0046): void {
    if (this.pullingWell || this.screamerActive) return;
    if (this.hidingSpot) {
      const nextYaw = this.playerYaw - dx * sensitivity * 0.65;
      const diff = Math.atan2(Math.sin(nextYaw - this.hideBaseYaw), Math.cos(nextYaw - this.hideBaseYaw));
      const clampedDiff = Math.max(-0.46, Math.min(0.46, diff));
      this.playerYaw = this.hideBaseYaw + clampedDiff;
      this.playerPitch = Math.max(-0.35, Math.min(0.32, this.playerPitch - dy * sensitivity * 0.55));
      return;
    }
    this.playerYaw -= dx * sensitivity;
    this.playerPitch = Math.max(-1.28, Math.min(1.22, this.playerPitch - dy * sensitivity));
  }

  public toggleCrouch(): void {
    if (this.pullingWell) return;
    if (this.crouching && this.underLowDoor) return;
    this.crouching = !this.crouching;
    this.emitHud();
  }

  public toggleFlashlight(): void {
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick(this.flashlightOn);
    this.emitHud();
  }

  private computeNearestPrompt(): TashInteractPrompt | null {
    const x = this.playerX;
    const z = this.playerZ;

    // Inside the pitch-dark zindan pit (Room 20)
    if (this.inPit) {
      const shardX = TASH_PIT_POS.x - 0.34;
      const shardZ = TASH_PIT_POS.z + 0.26;
      if (
        this.objective.shards.pit.status === 'world' &&
        Math.hypot(x - shardX, z - shardZ) < 1.15
      ) {
        return {
          action: 'pickup_pit',
          holdRequired: false,
          progress: 0,
          labelRu: 'Взять часть тундука',
          labelKy: 'Түндүк бөлүгүн алуу',
        };
      }
      // Ladder on the east inner shaft wall
      const ladderX = TASH_PIT_POS.x + TASH_PIT_HALF_SIZE - 0.14;
      if (Math.hypot(x - ladderX, z - TASH_PIT_POS.z) < 0.95) {
        return {
          action: 'exit_pit',
          holdRequired: false,
          progress: 0,
          labelRu: 'Вылезти из ямы-зиндана',
          labelKy: 'Зиндандан чыгуу',
        };
      }
      return null;
    }

    // Currently inside a hiding wardrobe — allow exiting with E
    if (this.hidingSpot) {
      return {
        action: 'exit_hide',
        holdRequired: false,
        progress: 0,
        labelRu: 'Выйти из шкафа',
        labelKy: 'Шкафтан чыгуу',
      };
    }

    // 1) Random cell shard
    if (
      this.objective.shards.cell.status === 'world' &&
      Math.hypot(x - this.objective.cellSpot.x, z - this.objective.cellSpot.z) < 1.75
    ) {
      return {
        action: 'pickup_cell',
        holdRequired: false,
        progress: 0,
        labelRu: 'Взять часть тундука',
        labelKy: 'Түндүк бөлүгүн алуу',
      };
    }

    // 2) Well shaft shard (hold E while staring down!)
    if (
      this.objective.shards.well.status === 'world' &&
      Math.hypot(x - TASH_WELL_POS.x, z - TASH_WELL_POS.z) < 1.9
    ) {
      return {
        action: 'pull_well',
        holdRequired: true,
        progress: this.objective.wellPullProgress,
        labelRu: 'Достать со дна колодца',
        labelKy: 'Кудуктун түбүнөн тартуу',
      };
    }

    // 3) Pit-zindan descent rim
    if (Math.hypot(x - TASH_PIT_POS.x, z - TASH_PIT_POS.z) < 1.95) {
      return {
        action: 'enter_pit',
        holdRequired: false,
        progress: 0,
        labelRu: 'Спуститься в яму-зиндан',
        labelKy: 'Зиндан-чуңкурга түшүү',
      };
    }

    // 4) Steal Shard 4 off Jez Tyrmak's belt while she sleeps by the hearth!
    if (
      this.objective.shards.hearth.status === 'world' &&
      this.jez.state === 'sleep' &&
      Math.hypot(x - this.jez.x, z - this.jez.z) < 2.65
    ) {
      return {
        action: 'take_hearth',
        holdRequired: true,
        progress: this.objective.hearthTakeProgress,
        labelRu: 'Забрать часть с пояса Жез тырмак',
        labelKy: 'Жез тырмактын курунан бөлүктү алуу',
      };
    }

    // 4b) Hiding wardrobe in cells 1-12
    for (const spot of TASH_HIDING_SPOTS) {
      if (Math.hypot(x - spot.x, z - spot.z) < 1.55) {
        return {
          action: 'enter_hide',
          holdRequired: false,
          progress: 0,
          labelRu: 'Спрятаться в шкаф',
          labelKy: 'Шкафка жашынуу',
        };
      }
    }

    // 5) Main entrance door with Tunduk socket
    if (Math.hypot(x - TASH_MAIN_DOOR_POS.x, z - TASH_MAIN_DOOR_POS.z) < 2.25) {
      if (this.objective.doorOpen) {
        return {
          action: 'door_exit',
          holdRequired: false,
          progress: 1,
          labelRu: 'Рассвет открыл дверь — выходите',
          labelKy: 'Таң атып, эшик ачылды — чыгыңыз',
        };
      }
      if (getCarriedShards(this.objective).length > 0) {
        return {
          action: 'insert_door',
          holdRequired: false,
          progress: countShardsInserted(this.objective) / TUNDUK_TOTAL_SHARDS,
          labelRu: `Вставить часть тундука (${countShardsInserted(this.objective)}/${TUNDUK_TOTAL_SHARDS})`,
          labelKy: `Түндүк бөлүгүн салуу (${countShardsInserted(this.objective)}/${TUNDUK_TOTAL_SHARDS})`,
        };
      }
      return {
        action: 'door_locked_empty',
        holdRequired: false,
        progress: countShardsInserted(this.objective) / TUNDUK_TOTAL_SHARDS,
        labelRu: `Гнездо тундука пусто (${countShardsInserted(this.objective)}/${TUNDUK_TOTAL_SHARDS})`,
        labelKy: `Түндүк орду бош (${countShardsInserted(this.objective)}/${TUNDUK_TOTAL_SHARDS})`,
      };
    }

    return null;
  }

  private handleCollectedShard(id: TundukShardId): void {
    const ok = collectShard(this.objective, id);
    if (!ok) return;
    this.audio.playShardPickup();
    const found = countShardsFound(this.objective);
    const nm = SHARD_NAMES[id];
    this.showToast(
      `${nm.ru} (${found}/${TUNDUK_TOTAL_SHARDS}) — отнесите к главной двери`,
      `${nm.ky} (${found}/${TUNDUK_TOTAL_SHARDS}) — башкы эшикке алып барыңыз`,
      3.8
    );
    this.syncObjectiveVisuals();
  }

  private stepInteractions(dt: number): void {
    const holdE = this.keys.has('KeyE') || this.virtualInteractHeld;
    const pressedE = this.interactPressedThisTick;
    this.interactPressedThisTick = false;

    const prompt = this.computeNearestPrompt();
    this.activePrompt = prompt;
    this.pullingWell = false;

    if (prompt?.action === 'pull_well' && holdE) {
      this.pullingWell = true;
      // Draw player snugly to outer collar (safe from collision) and gaze straight down into water mirror
      const dx = this.playerX - TASH_WELL_POS.x;
      const dz = this.playerZ - TASH_WELL_POS.z;
      const dist = Math.max(0.01, Math.hypot(dx, dz));
      const targetDist = TASH_WELL_OUTER_RADIUS + 0.42;
      const goalX = TASH_WELL_POS.x + (dx / dist) * targetDist;
      const goalZ = TASH_WELL_POS.z + (dz / dist) * targetDist;
      this.playerX = THREE.MathUtils.damp(this.playerX, goalX, 6.5, dt);
      this.playerZ = THREE.MathUtils.damp(this.playerZ, goalZ, 6.5, dt);

      const targetYaw = Math.atan2(this.playerX - TASH_WELL_POS.x, this.playerZ - TASH_WELL_POS.z);
      const yawDiff = Math.atan2(Math.sin(targetYaw - this.playerYaw), Math.cos(targetYaw - this.playerYaw));
      this.playerYaw = Math.abs(yawDiff) < 0.002 ? targetYaw : THREE.MathUtils.damp(this.playerYaw, this.playerYaw + yawDiff, 7.5, dt);
      this.playerPitch = Math.abs(-1.32 - this.playerPitch) < 0.002 ? -1.32 : THREE.MathUtils.damp(this.playerPitch, -1.32, 7.0, dt);
      this.walkBobPhase = THREE.MathUtils.damp(this.walkBobPhase, 0, 14.0, dt);

      this.objective.wellPullProgress = Math.min(
        1,
        this.objective.wellPullProgress + dt / TUNDUK_WELL_PULL_DURATION
      );
      if (this.objective.wellPullProgress >= 0.32 && !this.wellScareFiredThisPull) {
        this.wellScareFiredThisPull = true;
        this.scares.triggerSpecific('well_reflection');
        this.audio.playHeartbeat(0.95);
        this.world.setWellSecondFaceOpacity(0.98);
      }
      this.ropeCreakAccum += dt;
      if (this.ropeCreakAccum >= 0.48) {
        this.ropeCreakAccum = 0;
        this.audio.playRopeCreak(this.objective.wellPullProgress);
        this.noiseEvent = { x: TASH_WELL_POS.x, z: TASH_WELL_POS.z, radius: 14.5 };
      }
      if (this.objective.wellPullProgress >= 1) {
        this.pullingWell = false;
        this.handleCollectedShard('well');
      } else {
        this.syncShardVisualsOnly();
      }
      return;
    }

    if (prompt?.action === 'take_hearth' && holdE) {
      this.walkBobPhase = THREE.MathUtils.damp(this.walkBobPhase, 0, 14.0, dt);
      this.objective.hearthTakeProgress = Math.min(
        1,
        this.objective.hearthTakeProgress + dt / TUNDUK_HEARTH_TAKE_DURATION
      );
      if (this.objective.hearthTakeProgress >= 1) {
        this.handleCollectedShard('hearth');
        // Stealing from her belt wakes her up with a sudden copper shriek!
        this.jez.state = 'chase';
        this.jez.stateTimer = 8.0;
        this.jez.nextSleepIn = 40;
        this.audio.playJezShriek();
        this.showToast(
          'Она проснулась! Бегите и прячьтесь!',
          'Ал ойгонду! Качып, жашыныңыз!',
          3.4
        );
      }
      return;
    }

    // Slow gentle decay only if player stops pulling mid-way
    if (this.objective.shards.hearth.status === 'world' && this.objective.hearthTakeProgress > 0) {
      this.objective.hearthTakeProgress = Math.max(0, this.objective.hearthTakeProgress - dt * 0.45);
    }

    if (!pressedE || !prompt) return;

    switch (prompt.action) {
      case 'enter_hide': {
        let bestSpot: TashHidingSpot | null = null;
        let bestDist = Infinity;
        for (const s of TASH_HIDING_SPOTS) {
          const d = Math.hypot(this.playerX - s.x, this.playerZ - s.z);
          if (d < bestDist) {
            bestDist = d;
            bestSpot = s;
          }
        }
        if (bestSpot) {
          this.hidingSpot = bestSpot;
          this.timesHidden++;
          this.playerX = bestSpot.x;
          this.playerZ = bestSpot.z;
          this.hideBaseYaw = bestSpot.faceYaw;
          this.playerYaw = bestSpot.faceYaw;
          this.playerPitch = -0.02;
          this.crouching = true;
          this.audio.playClosetCreak();
          this.emitHud();
        }
        break;
      }
      case 'exit_hide': {
        if (this.hidingSpot) {
          const spot = this.hidingSpot;
          this.hidingSpot = null;
          this.scares.clawsSlitActive = false;
          this.scares.clawsSlitTimer = 0;
          this.playerX = spot.exitX;
          this.playerZ = spot.exitZ;
          this.crouching = false;
          this.audio.playClosetCreak();
          this.emitHud();
        }
        break;
      }
      case 'pickup_cell':
        this.handleCollectedShard('cell');
        break;
      case 'pickup_pit':
        this.handleCollectedShard('pit');
        break;
      case 'enter_pit':
        this.inPit = true;
        this.pitReturnPos = { x: this.playerX, z: this.playerZ };
        this.playerX = TASH_PIT_POS.x + 0.36;
        this.playerZ = TASH_PIT_POS.z;
        this.playerYaw = Math.PI / 2;
        this.playerPitch = -0.22;
        this.crouching = false;
        this.audio.playPitClimb();
        this.noiseEvent = { x: TASH_PIT_POS.x, z: TASH_PIT_POS.z, radius: 10 };
        this.showToast(
          'Яма-зиндан — здесь полная темнота [F]',
          'Зиндан-чуңкур — бул жерде капкараңгы [F]',
          3.2
        );
        break;
      case 'exit_pit':
        this.inPit = false;
        this.playerX = this.pitReturnPos.x;
        this.playerZ = this.pitReturnPos.z;
        this.playerPitch = -0.1;
        this.audio.playPitClimb();
        this.noiseEvent = { x: TASH_PIT_POS.x, z: TASH_PIT_POS.z, radius: 10 };
        break;
      case 'insert_door': {
        const res = insertNextCarriedShard(this.objective);
        if (res.insertedId) {
          this.audio.playShardInsert(res.totalInserted);
          this.noiseEvent = { x: TASH_MAIN_DOOR_POS.x, z: TASH_MAIN_DOOR_POS.z, radius: 16 };
          if (res.completed) {
            this.showToast(
              'Тундук собран — рассвет открывает дверь!',
              'Түндүк чогулду — таң атып, эшик ачылууда!',
              4.5
            );
            if (!this.dawnSoundPlayed) {
              this.dawnSoundPlayed = true;
              this.audio.playDawnDoorOpen();
            }
          } else {
            this.showToast(
              `Часть вставлена (${res.totalInserted}/${TUNDUK_TOTAL_SHARDS})`,
              `Бөлүк салынды (${res.totalInserted}/${TUNDUK_TOTAL_SHARDS})`,
              2.6
            );
          }
          this.syncObjectiveVisuals();
        }
        break;
      }
      case 'door_locked_empty':
        this.showToast(
          `Найдите все части тундука (${countShardsInserted(this.objective)}/${TUNDUK_TOTAL_SHARDS})`,
          `Түндүктүн бардык бөлүктөрүн табыңыз (${countShardsInserted(this.objective)}/${TUNDUK_TOTAL_SHARDS})`,
          2.6
        );
        break;
      default:
        break;
    }
  }

  private updateTitleCamera(elapsed: number): void {
    const driftX = Math.sin(elapsed * 0.22) * 0.35;
    const driftZ = Math.cos(elapsed * 0.16) * 0.6;
    this.camera.position.set(TASH_SPAWN.x + driftX, 1.72, TASH_SPAWN.z - 2.6 + driftZ);
    this.camera.lookAt(TASH_HEARTH_POS.x, 1.15, TASH_HEARTH_POS.z);

    this.flashlight.intensity = 9.0;
    this.flashlight.position.copy(this.camera.position);
    this.flashlightTarget.position.set(TASH_HEARTH_POS.x, 1.15, TASH_HEARTH_POS.z);
  }

  private syncCameraAndFlashlight(): void {
    const bob = Math.sin(this.walkBobPhase) * (this.crouching ? 0.022 : 0.04);
    let camX = this.playerX;
    let camZ = this.playerZ;
    if (this.wellLeanFactor > 0.001) {
      const dx = TASH_WELL_POS.x - this.playerX;
      const dz = TASH_WELL_POS.z - this.playerZ;
      const d = Math.hypot(dx, dz);
      if (d > 0.01) {
        const leanDist = Math.min(0.76, d * 0.65) * this.wellLeanFactor;
        camX += (dx / d) * leanDist;
        camZ += (dz / d) * leanDist;
      }
    }
    this.camera.position.set(camX, this.visualY + bob, camZ);
    this.camera.rotation.set(this.playerPitch, this.playerYaw, 0, 'YXZ');

    this._fwd.set(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    this._right.set(1, 0, 0).applyEuler(this.camera.rotation).normalize();
    this.flashlight.position
      .copy(this.camera.position)
      .addScaledVector(this._right, 0.14)
      .addScaledVector(this._fwd, 0.12);
    this.flashlightTarget.position.copy(this.camera.position).addScaledVector(this._fwd, 8.0);
    this.flashlight.intensity = this.flashlightOn ? 32.0 : 0;
  }

  private stepPlaying(dt: number): void {
    this.runElapsedSec += dt;

    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer === 0) {
        this.toastRu = null;
        this.toastKy = null;
      }
    }

    // Advance dawn light & double-door swing smoothly once 4/4 shards are locked in
    if (this.objective.doorOpen) {
      const prevDawn = this.objective.dawnIntensity;
      const prevDoor = this.objective.doorOpenProgress;
      this.objective.dawnIntensity = Math.min(1, this.objective.dawnIntensity + dt * 0.85);
      if (this.objective.dawnIntensity > 0.35) {
        this.objective.doorOpenProgress = Math.min(1, this.objective.doorOpenProgress + dt * 0.45);
      }
      if (prevDawn !== this.objective.dawnIntensity || prevDoor !== this.objective.doorOpenProgress) {
        this.syncObjectiveVisuals();
      }
    }

    this.stepInteractions(dt);

    // ---- SCREAMER JUMPSCARE SEQUENCE ----
    if (this.screamerActive) {
      this.screamerTimer -= dt;
      this.screamerFlash = Math.abs(Math.sin(this.elapsed * 28));
      this._fwd.set(0, 0, -1).applyEuler(this.camera.rotation).normalize();
      this.jezRig.root.position.set(
        this.camera.position.x + this._fwd.x * 0.72,
        this.camera.position.y - 1.94,
        this.camera.position.z + this._fwd.z * 0.72
      );
      this.jezRig.root.rotation.y = Math.atan2(-this._fwd.x, -this._fwd.z);
      this.jezRig.updateAnimation(dt, 'screamer', this.elapsed);
      this.camera.position.x += (Math.random() - 0.5) * 0.05;
      this.camera.position.y += (Math.random() - 0.5) * 0.04;
      this.emitHud();
      if (this.screamerTimer <= 0) {
        this.screamerActive = false;
        this.screamerFlash = 0;
        this.setMode('gameover');
      }
      return;
    }

    // Movement locked while hauling well rope or hiding inside wardrobe
    let actualDist = 0;
    let sprinting = false;
    let floorNow: TashFloorType = 'stone';

    if (!this.pullingWell && !this.hidingSpot) {
      let moveRight = this.virtualMoveX;
      let moveForward = this.virtualMoveZ;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;

      const len = Math.hypot(moveRight, moveForward);
      if (len > 1) {
        moveRight /= len;
        moveForward /= len;
      }

      sprinting =
        !this.crouching &&
        !this.inPit &&
        (this.virtualSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
      const speed = this.crouching
        ? TASH_CROUCH_SPEED
        : sprinting
          ? TASH_RUN_SPEED
          : TASH_WALK_SPEED;

      const sinY = Math.sin(this.playerYaw);
      const cosY = Math.cos(this.playerYaw);
      const worldDx = (-sinY * moveForward + cosY * moveRight) * speed * dt;
      const worldDz = (-cosY * moveForward - sinY * moveRight) * speed * dt;

      if (this.inPit) {
        // Clamp neatly inside the small stone zindan shaft
        const inner = TASH_PIT_HALF_SIZE - 0.44;
        const nx = Math.max(TASH_PIT_POS.x - inner, Math.min(TASH_PIT_POS.x + inner, this.playerX + worldDx));
        const nz = Math.max(TASH_PIT_POS.z - inner, Math.min(TASH_PIT_POS.z + inner, this.playerZ + worldDz));
        actualDist = Math.hypot(nx - this.playerX, nz - this.playerZ);
        this.playerX = nx;
        this.playerZ = nz;
        floorNow = 'stone';
        this.blockedByLowDoor = false;
        this.underLowDoor = false;
      } else {
        const res = resolveTashRabatMove(
          this.playerX,
          this.playerZ,
          worldDx,
          worldDz,
          this.crouching,
          this.objective.doorOpen && this.objective.doorOpenProgress > 0.55
        );
        actualDist = Math.hypot(res.x - this.playerX, res.z - this.playerZ);
        this.playerX = res.x;
        this.playerZ = res.z;
        this.blockedByLowDoor = res.blockedByLowDoor;
        this.underLowDoor = res.underLowDoor;
        floorNow = res.floor;
      }
    }

    // ---- PART 3: STEP JEZ TYRMAK AI & ANIMATION ----
    const jezEvents = stepJezAI(
      this.jez,
      {
        playerX: this.playerX,
        playerZ: this.playerZ,
        playerCrouching: this.crouching,
        playerRunning: sprinting && actualDist > 0.005,
        playerMoving: actualDist > 0.002,
        playerFlashlightOn: this.flashlightOn,
        playerInPit: this.inPit,
        playerHidingSpotId: this.hidingSpot?.id ?? null,
        hidingSpotX: this.hidingSpot?.x,
        hidingSpotZ: this.hidingSpot?.z,
        noiseEvent: this.noiseEvent,
        playerStealingBelt: Boolean(
          this.activePrompt?.action === 'take_hearth' &&
            (this.keys.has('KeyE') || this.virtualInteractHeld)
        ),
        shardsFound: countShardsFound(this.objective),
        speedMultiplier: getJezSpeedMultiplier(countShardsFound(this.objective)),
      },
      dt
    );
    this.noiseEvent = null;

    if (jezEvents.justWoke) {
      this.audio.playJezShriek();
    } else if (jezEvents.justSpotted) {
      this.audio.playHeartbeat(1.0);
    } else if (jezEvents.justSlept) {
      this.showToast(
        'Жез тырмак уснула у очага',
        'Жез тырмак очок жанында уктап калды',
        3.4
      );
    }

    if (jezEvents.caughtPlayer) {
      this.hidingSpot = null;
      this.scares.clawsSlitActive = false;
      this.scares.clawsSlitTimer = 0;
      this.screamerActive = true;
      this.screamerTimer = 1.45;
      this.audio.playJezShriek();
      this.emitHud();
      return;
    }

    // Animate wardrobe doors gently ajar when Jez peeks inside!
    for (const spot of TASH_HIDING_SPOTS) {
      const targetOpen = jezEvents.peekSpotId === spot.id ? 0.52 : 0;
      const cur = this.hideDoorOpenMap.get(spot.id) ?? 0;
      const next = THREE.MathUtils.damp(cur, targetOpen, 4.5, dt);
      this.hideDoorOpenMap.set(spot.id, next);
      this.world.setHidingDoorOpen(spot.id, next);
    }

    this.jezRig.root.position.set(this.jez.x, 0, this.jez.z);
    this.jezRig.root.rotation.y = this.jez.yaw;
    const animState: JezAnimState =
      this.jez.state === 'returning_sleep' ? 'patrol' : this.jez.state;
    this.jezRig.updateAnimation(dt, animState, this.elapsed);

    // Spatial claw-scrape & heartbeat dread cues
    const jezDist = Math.hypot(this.playerX - this.jez.x, this.playerZ - this.jez.z);
    if (this.jez.state !== 'sleep' && jezDist < 16) {
      this.clawScrapeAccum += dt;
      const scrapeInterval = this.jez.state === 'chase' ? 0.62 : 1.75;
      if (this.clawScrapeAccum >= scrapeInterval) {
        this.clawScrapeAccum = 0;
        this._right.set(1, 0, 0).applyEuler(this.camera.rotation).normalize();
        const dirX = this.jez.x - this.playerX;
        const dirZ = this.jez.z - this.playerZ;
        const dNorm = Math.max(0.01, Math.hypot(dirX, dirZ));
        const pan = (dirX / dNorm) * this._right.x + (dirZ / dNorm) * this._right.z;
        this.audio.playClawScrape(jezDist, pan);
      }
    }
    if (this.jez.state !== 'sleep' && jezDist < 9.5) {
      this.heartbeatAccum += dt;
      const beatInterval = Math.max(0.45, 0.45 + (jezDist / 9.5) * 0.85);
      if (this.heartbeatAccum >= beatInterval) {
        this.heartbeatAccum = 0;
        this.audio.playHeartbeat(1 - jezDist / 9.5);
      }
    }

    // ---- PART 4: SCARY MOMENTS & KOMUZ AMBIENCE ----
    const playerMoving = actualDist > 0.002;
    this.stoppedDuration = playerMoving ? 0 : this.stoppedDuration + dt;
    const currentRoom = getRoomAtWorld(this.playerX, this.playerZ);

    this.audio.tickAmbience(dt, this.jez.state === 'chase' || this.jez.state === 'peek');

    const { triggered, playWallStep } = this.scares.tick({
      dt,
      roomId: currentRoom?.id ?? null,
      hiding: Boolean(this.hidingSpot),
      pullingWell: this.pullingWell,
      playerMoving,
      playerStoppedRecently: this.stoppedDuration > 0.35 && this.stoppedDuration < 4.5,
      inPit: this.inPit,
      jezSleeping: this.jez.state === 'sleep',
    });

    if (playWallStep) {
      this.audio.playWallEchoStep(playWallStep.extraStep);
    }

    if (triggered) {
      switch (triggered.id) {
        case 'claws_slit':
          this.audio.playClawScrape(1.2, 0.2, 1.4);
          break;
        case 'mimic_voice':
          this.audio.playMimicWhisper();
          if (triggered.phraseRu && triggered.phraseKy) {
            this.showToast(triggered.phraseRu, triggered.phraseKy, 4.0);
          }
          break;
        case 'lamps_blackout':
          this.lastLampSnuffed = -1;
          break;
        case 'wall_footsteps':
          break;
        case 'scratched_door':
          this.audio.playClawScrape(4.5, -0.4, 1.2);
          this.world.setScratchMarksVisible(true);
          break;
        case 'well_reflection':
          this.audio.playHeartbeat(0.9);
          this.world.setWellSecondFaceOpacity(0.92);
          break;
        case 'beshik_lullaby':
          this.audio.playBeshikLullaby();
          break;
        case 'disappearing_travelers':
          this.world.setTravelersVisible(this.scares.travelersRemaining);
          this.showToast('В зале стало тише...', 'Залда жымжырт болуп калды...', 3.2);
          break;
      }
    }

    // Continuous scare visual synchronization
    this.world.setTravelersVisible(this.scares.travelersRemaining);
    this.world.setBeshikRocking(this.scares.beshikActive, this.elapsed);
    this.world.setWellSecondFaceOpacity(
      this.scares.wellFaceActive ? Math.min(1, this.scares.wellFaceTimer * 0.85) : 0
    );
    this.world.setSconceBlackoutProgress(
      this.scares.lampsBlackoutProgress,
      this.scares.lampsBlackoutActive
    );
    if (this.scares.lampsBlackoutActive) {
      const snuffedNow = Math.floor(this.scares.lampsBlackoutProgress * 5.5);
      if (snuffedNow > this.lastLampSnuffed && snuffedNow < 5) {
        this.lastLampSnuffed = snuffedNow;
        this.audio.playLampSnuff();
      }
    } else {
      this.lastLampSnuffed = -1;
    }

    // Victory trigger: walk southward past the open main door portal into the dawn!
    if (
      this.objective.doorOpen &&
      this.objective.doorOpenProgress > 0.55 &&
      this.playerZ > TASH_MAIN_DOOR_POS.z + 0.35
    ) {
      this.objective.escaped = true;
      this.setMode('victory');
      return;
    }

    // Smooth eye height (including climbing down/up pit-zindan, peering inside wardrobe, or leaning over well rim!)
    const baseY = this.inPit ? TASH_PIT_FLOOR_Y : 0;
    const targetEye = this.hidingSpot
      ? 1.42
      : this.pullingWell
        ? 1.8
        : baseY + (this.crouching ? EYE_HEIGHT_CROUCH : EYE_HEIGHT_STAND);
    this.visualY += (targetEye - this.visualY) * Math.min(1, dt * 8.5);
    this.wellLeanFactor = THREE.MathUtils.damp(this.wellLeanFactor, this.pullingWell ? 1 : 0, 7.0, dt);

    // Smooth oppressive pitch darkness inside the zindan pit (room 20 requirement)
    const targetDark = this.inPit ? 1 : 0;
    this.darknessFactor += (targetDark - this.darknessFactor) * Math.min(1, dt * 3.5);
    this.ambientLight.intensity = 0.28 * (1 - this.darknessFactor * 0.96);
    this.hemiLight.intensity = 0.34 * (1 - this.darknessFactor * 0.95);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = 2.2 * (1 - this.darknessFactor * 0.65);
      this.scene.fog.far = 13.5 * (1 - this.darknessFactor * 0.68);
    }

    // Head bob & footsteps
    if (actualDist > 0.002) {
      const freq = sprinting ? 12.2 : this.crouching ? 6.4 : 8.8;
      this.walkBobPhase += dt * freq;
      this.footstepAccum += actualDist;
      const stride = sprinting ? 1.55 : this.crouching ? 0.92 : 1.25;
      if (this.footstepAccum >= stride) {
        this.footstepAccum = 0;
        this.audio.playFootstep(floorNow, sprinting, this.crouching);
      }
    } else {
      this.walkBobPhase += (0 - this.walkBobPhase) * Math.min(1, dt * 3);
    }

    const targetWind = this.inPit
      ? 0.03
      : currentRoom?.id === 'hall_15' || currentRoom?.id === 'well_25'
        ? 0.13
        : 0.065;
    this.audio.setWindLevel(targetWind);

    this.syncCameraAndFlashlight();

    this.hudAccum += dt;
    const hudInterval = this.pullingWell || (this.activePrompt?.holdRequired && (this.keys.has('KeyE') || this.virtualInteractHeld)) ? 0.032 : 0.07;
    if (this.hudAccum >= hudInterval) {
      this.hudAccum = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const room = getRoomAtWorld(this.playerX, this.playerZ);
    const floor = this.inPit ? 'stone' : getFloorAtWorld(this.playerX, this.playerZ);
    const shardsFound = countShardsFound(this.objective);
    const shardsInserted = countShardsInserted(this.objective);
    this.callbacks.onHudUpdate({
      mode: this.mode,
      roomId: room?.id ?? null,
      roomNumber: room?.number ?? null,
      roomNameRu: this.inPit ? 'Дно ямы-зиндана (темнота)' : (room?.nameRu ?? 'Таш-Рабат'),
      roomNameKy: this.inPit ? 'Зиндандын түбү (караңгы)' : (room?.nameKy ?? 'Таш-Рабат'),
      floor,
      flashlightOn: this.flashlightOn,
      crouching: this.crouching,
      blockedByLowDoor: this.blockedByLowDoor,
      underLowDoor: this.underLowDoor,
      pointerLocked: this.pointerLocked,
      muted: this.muted,
      isSoftwareGl: this.isSoftwareGl,
      shards: {
        cell: this.objective.shards.cell.status,
        well: this.objective.shards.well.status,
        pit: this.objective.shards.pit.status,
        hearth: this.objective.shards.hearth.status,
      },
      shardsFound,
      shardsInserted,
      jezSpeedMultiplier: getJezSpeedMultiplier(shardsFound),
      inPit: this.inPit,
      pullingWell: this.pullingWell,
      doorOpen: this.objective.doorOpen,
      elapsedSec: this.runElapsedSec,
      prompt: this.activePrompt,
      toastRu: this.toastRu,
      toastKy: this.toastKy,
      hiding: Boolean(this.hidingSpot),
      jezDist: Math.hypot(this.playerX - this.jez.x, this.playerZ - this.jez.z),
      jezState: this.jez.state,
      screamerActive: this.screamerActive,
      screamerFlash: this.screamerFlash,
      timesHidden: this.timesHidden,
      clawsSlitActive: this.scares.clawsSlitActive,
    });
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        this.frameId = window.setTimeout(this.tick, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    this.loop(performance.now());
  };

  private loop = (nowMs: number) => {
    if (this.disposed) return;

    const dt = clampDt((nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;
    this.elapsed += dt;

    this.world.update(this.elapsed);

    if (this.mode === 'title') {
      this.updateTitleCamera(this.elapsed);
    } else if (this.mode === 'playing') {
      this.stepPlaying(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onWindowMouseUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('mousedown', this.onCanvasMouseDown);

    this.audio.dispose();

    this.jezRig.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
