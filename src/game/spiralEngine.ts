import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameMode, GraphicsQuality, QUALITY_PRESETS } from './types';
import { safeRequestPointerLock } from './pointerLock';
import {
  DEFAULT_AMBIENT_LEVEL,
  DEFAULT_EXPOSURE,
  DEFAULT_FOG_DENSITY,
  EYE_HEIGHT_CROUCH,
  EYE_HEIGHT_STAND,
  clampDt,
  updateStamina,
} from './rules';
import {
  AlbastySpiralMode,
  AlbastySpiralState,
  MAX_U,
  SPIRAL_CROUCH_SPEED,
  SPIRAL_RUN_SPEED,
  SPIRAL_WALK_SPEED,
  START_RADIUS,
  START_U,
  TIERS,
  createInitialAlbastyState,
  floorHeightAtU,
  getProgressPercent,
  moveOnSpiral,
  pointOnSpiral,
  stepAlbastyOnSpiral,
  tierAtU,
} from './spiralMath';
import { createBuranaTextures, BuranaTexturePack } from './textures';
import { buildSpiralTower, SpiralTowerWorld } from './spiralTower';
import { SpiralAudioEngine } from './spiralAudio';
import { createAlbastyModel, AlbastyRig } from './albarstyModel';

export interface SpiralHudSnapshot {
  mode: GameMode;
  tier: number; // 18..1, 0 (exit)
  totalTiers: number;
  progressPct: number; // 0..100
  battery: number; // 0..100
  flashlightOn: boolean;
  stamina: number;
  breath: number; // 0..100
  holdingBreath: boolean;
  crouching: boolean;
  inNiche: boolean;
  inLowNiche: boolean;
  blockedByLowLintel: boolean;
  onRottenStep: boolean;
  pointerLocked: boolean;
  muted: boolean;
  elapsedSec: number;
  batteriesCollected: number;
  timesHidden: number;
  albastyDist: number;
  albastyMode: AlbastySpiralMode;
  suspicion: number;
  screamerActive: boolean;
  screamerFlash: number;
  exitReached: boolean;
  bestTimeSec: number | null;
  isSoftwareGl: boolean;
  fogFarMeters: number;
}

export interface SpiralEngineCallbacks {
  onHudUpdate: (snap: SpiralHudSnapshot) => void;
  onModeChange: (mode: GameMode) => void;
  onExitReached: (elapsedSec: number) => void;
}

const START_BATTERY = 65;
const BATTERY_DRAIN_PER_SEC = 0.42;
const BREATH_DRAIN_PER_SEC = 18;
const BREATH_RECOVER_PER_SEC = 28;
const SCREAMER_DURATION_SEC = 1.45;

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

export class SpiralDescentEngine {
  private container: HTMLElement;
  private callbacks: SpiralEngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: BuranaTexturePack;
  private tower: SpiralTowerWorld;
  private albastyRig: AlbastyRig;
  private audio: SpiralAudioEngine;
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private moonDirLight: THREE.DirectionalLight;
  private screamerLight: THREE.PointLight;
  private dustPoints: THREE.Points;
  private dustPositions: Float32Array;
  private resizeObserver: ResizeObserver;

  private frameId = 0;
  private lastFrameMs = 0;
  private disposed = false;
  private elapsed = 0;
  private hudAccum = 0;
  private footstepAccum = 0;

  // Player state
  private mode: GameMode = 'title';
  private quality: GraphicsQuality = 'medium';
  private playerX = Math.cos(START_U) * START_RADIUS;
  private playerZ = Math.sin(START_U) * START_RADIUS;
  private playerU = START_U;
  private floorY = floorHeightAtU(START_U);
  private visualY = floorHeightAtU(START_U) + EYE_HEIGHT_STAND;
  private playerYaw = 0.44;
  private playerPitch = -0.32;
  private crouching = false;
  private holdingBreath = false;
  private breath = 100;
  private breathDepletedCooldown = 0;
  private inNiche = false;
  private inLowNiche = false;
  private blockedByLowLintel = false;
  private wasInNiche = false;
  private onRottenStep = false;
  private flashlightOn = true;
  private battery = START_BATTERY;
  private stamina = 100;
  private exposure = DEFAULT_EXPOSURE;
  private ambientLevel = DEFAULT_AMBIENT_LEVEL;
  private fogDensity = DEFAULT_FOG_DENSITY;
  private elapsedRunSec = 0;
  private batteriesCollected = 0;
  private timesHidden = 0;
  private bestTimeSec: number | null = null;
  private walkBobPhase = 0;

  // Albasty AI & Screamer state
  private albasty: AlbastySpiralState = createInitialAlbastyState();
  private albastyDist = 12;
  private screamerTimer = 0;
  private screamerActive = false;
  private screamerFlash = 0;

  // Input
  private keys = new Set<string>();
  private pointerLocked = false;
  private lastPointerLockExitMs = 0;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchControlsEnabled = false;
  private virtualStrafe = 0;
  private virtualForward = 0;
  private virtualSprint = false;

  constructor(
    container: HTMLElement,
    initialQuality: GraphicsQuality,
    initialMuted: boolean,
    bestTimeSec: number | null,
    initialLighting: { exposure: number; ambientLevel: number; fogDensity: number },
    callbacks: SpiralEngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.quality = initialQuality;
    this.bestTimeSec = bestTimeSec;
    this.exposure = initialLighting.exposure;
    this.ambientLevel = initialLighting.ambientLevel;
    this.fogDensity = initialLighting.fogDensity;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.exposure;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'burana-spiral-canvas');
    container.appendChild(this.renderer.domElement);

    // Cold desaturated moonlit gloom: silhouettes stay readable 2–3m ahead; beyond 6–8m fades cleanly into fog.
    const fogFar = this.computeFogFar(this.fogDensity);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070d18);
    this.scene.fog = new THREE.Fog(0x070d18, Math.max(0.9, fogFar * 0.24), fogFar);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.025;
    pmrem.dispose();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(68, width / height, 0.1, 60);
    this.camera.rotation.order = 'YXZ';

    // Weak cold-blue ambient + hemisphere light so shadows never crush to pure black, yet colors stay muted
    this.ambientLight = new THREE.AmbientLight(0x4c71ab, this.ambientLevel * 1.15);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x5b82bf, 0x1d293d, this.ambientLevel * 1.05);
    this.scene.add(this.hemiLight);

    this.moonDirLight = new THREE.DirectionalLight(0x5a80b8, this.ambientLevel * 0.25);
    this.moonDirLight.position.set(12, 42, 8);
    this.scene.add(this.moonDirLight);

    // Balanced warm-neutral flashlight beam: crisp brick detail at center, smooth edge falloff, zero white blowout
    this.flashlight = new THREE.SpotLight(0xffebd2, 11.5, 14, Math.PI / 5.0, 0.92, 1.25);
    this.flashlight.position.set(0.14, -0.1, 0.04);
    this.flashlightTarget = new THREE.Object3D();
    this.flashlightTarget.position.set(0.02, -0.35, -5.0);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;
    this.scene.add(this.camera);

    // Harsher strobe crimson light mounted near camera for the jumpscare screamer
    this.screamerLight = new THREE.PointLight(0xff2c1a, 0, 5.5, 1.5);
    this.screamerLight.position.set(0, 0.08, -0.35);
    this.camera.add(this.screamerLight);

    // Build textures, 18-floor spiral tower, and terrifying Albasty model
    this.textures = createBuranaTextures(this.renderer);
    this.tower = buildSpiralTower(this.textures);
    this.scene.add(this.tower.group);

    this.albastyRig = createAlbastyModel(this.textures);
    this.scene.add(this.albastyRig.root);
    this.syncAlbastyTransform();

    // Soft floating dust motes caught in moonlight & flashlight beams around player
    const dustCount = 140;
    this.dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.65 + Math.random() * 2.4;
      this.dustPositions[i * 3] = Math.cos(a) * r;
      this.dustPositions[i * 3 + 1] = this.floorY - 4 + Math.random() * 11;
      this.dustPositions[i * 3 + 2] = Math.sin(a) * r;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xc2d2ea,
      map: this.textures.glowSprite,
      size: 0.08,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.scene.add(this.dustPoints);

    // PositionalAudio engine attached to camera listener
    this.audio = new SpiralAudioEngine(this.camera);
    this.audio.setMuted(initialMuted);

    this.applyQuality(initialQuality);
    this.handleResize(width, height);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        this.handleResize(entry.contentRect.width, entry.contentRect.height);
      }
    });
    this.resizeObserver.observe(container);

    document.body.dataset.state = 'title';
    this.lastFrameMs = performance.now();
    this.emitHud();
    this.scheduleNextFrame();
  }

  private computeFogFar(density: number): number {
    return THREE.MathUtils.clamp(1.0 / Math.max(0.04, density), 4.5, 22.0);
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const preset = QUALITY_PRESETS[quality];
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && preset.enableShadows;
  }

  public setExposure(value: number): void {
    this.exposure = THREE.MathUtils.clamp(value, 0.5, 2.0);
    this.renderer.toneMappingExposure = this.exposure;
    this.emitHud();
  }

  public setAmbientLevel(value: number): void {
    this.ambientLevel = THREE.MathUtils.clamp(value, 0.02, 0.6);
    this.ambientLight.intensity = this.ambientLevel * 1.15;
    this.hemiLight.intensity = this.ambientLevel * 1.05;
    this.moonDirLight.intensity = this.ambientLevel * 0.25;
    this.emitHud();
  }

  public setFogDensity(value: number): void {
    this.fogDensity = THREE.MathUtils.clamp(value, 0.04, 0.24);
    const far = this.computeFogFar(this.fogDensity);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = Math.max(0.8, far * 0.25);
      this.scene.fog.far = far;
    }
    this.emitHud();
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
    this.emitHud();
  }

  public setTouchControlsEnabled(enabled: boolean): void {
    this.touchControlsEnabled = enabled;
    if (!enabled) {
      this.virtualStrafe = 0;
      this.virtualForward = 0;
      this.virtualSprint = false;
    } else if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  public setVirtualMove(strafe: number, forward: number): void {
    this.virtualStrafe = Math.max(-1, Math.min(1, strafe));
    this.virtualForward = Math.max(-1, Math.min(1, forward));
  }

  public setVirtualSprint(sprinting: boolean): void {
    this.virtualSprint = sprinting;
  }

  public applyLookDelta(dx: number, dy: number): void {
    if (this.mode !== 'playing' || this.screamerActive) return;
    const sens = 0.0046;
    this.playerYaw -= dx * sens;
    this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - dy * sens, -1.2, 1.15);
  }

  public setHoldingBreath(active: boolean): void {
    if (active) {
      if (this.mode !== 'playing' || this.screamerActive) return;
      this.audio.unlockAndAttach(
        this.tower.exitAnchor,
        this.tower.upperSlitAnchor,
        this.albastyRig.root
      );
      if (this.breath > 6 && this.breathDepletedCooldown <= 0) {
        this.holdingBreath = true;
        this.emitHud();
      }
    } else if (this.holdingBreath) {
      this.holdingBreath = false;
      this.emitHud();
    }
  }

  public toggleCrouch(): void {
    if (this.mode !== 'playing' || this.screamerActive) return;
    if (this.crouching && this.inLowNiche) return;
    this.crouching = !this.crouching;
    this.emitHud();
  }

  public toggleFlashlight(): void {
    if (this.mode !== 'playing' || this.screamerActive) return;
    this.audio.unlockAndAttach(
      this.tower.exitAnchor,
      this.tower.upperSlitAnchor,
      this.albastyRig.root
    );
    if (this.battery > 0) {
      this.flashlightOn = !this.flashlightOn;
      this.audio.playFlashlightClick(this.flashlightOn);
    } else {
      this.audio.playFlashlightClick(false);
    }
    this.emitHud();
  }

  public startNewRun(fromUserGesture = true, testAlbastyOffset?: number, spawnUOverride?: number): void {
    if (fromUserGesture) {
      this.audio.unlockAndAttach(
        this.tower.exitAnchor,
        this.tower.upperSlitAnchor,
        this.albastyRig.root
      );
    }
    const spawnU = spawnUOverride ?? START_U;
    this.keys.clear();
    this.draggingLook = false;
    this.playerU = spawnU;
    this.playerX = Math.cos(spawnU) * START_RADIUS;
    this.playerZ = Math.sin(spawnU) * START_RADIUS;
    this.floorY = floorHeightAtU(spawnU);
    this.visualY = this.floorY + EYE_HEIGHT_STAND;
    this.playerYaw = spawnUOverride !== undefined ? -spawnU - Math.PI / 2 : 0.44;
    this.playerPitch = spawnUOverride !== undefined ? -0.14 : -0.32;
    this.crouching = false;
    this.holdingBreath = false;
    this.breath = 100;
    this.breathDepletedCooldown = 0;
    this.inNiche = false;
    this.inLowNiche = false;
    this.blockedByLowLintel = false;
    this.wasInNiche = false;
    this.onRottenStep = false;
    this.flashlightOn = true;
    this.battery = START_BATTERY;
    this.stamina = 100;
    this.elapsedRunSec = 0;
    this.batteriesCollected = 0;
    this.timesHidden = 0;
    this.screamerActive = false;
    this.screamerTimer = 0;
    this.screamerFlash = 0;
    this.screamerLight.intensity = 0;

    // Reset spare batteries
    for (const bp of this.tower.batteryPickups) {
      bp.collected = false;
    }

    // Spawn Albasty safely ~2 floors below with an opening grace period (closer only for ?testAlbasty=1)
    this.albasty =
      testAlbastyOffset !== undefined
        ? createInitialAlbastyState(spawnU - testAlbastyOffset, 0)
        : createInitialAlbastyState(spawnU - Math.PI * 3.8, 8);
    this.albastyDist = 18;
    this.syncAlbastyTransform();

    this.setMode('playing');
    this.camera.position.set(this.playerX, this.visualY, this.playerZ);
    this.camera.rotation.set(this.playerPitch, this.playerYaw, 0);
    this.flashlight.intensity = 11.5;
    this.tower.update(0, this.elapsed, this.playerU);
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
  }

  public triggerTestScreamer(): void {
    this.triggerScreamer();
  }

  public setMode(next: GameMode): void {
    this.mode = next;
    document.body.dataset.state =
      next === 'victory' || next === 'gameover' ? 'gameover' : next;
    if (next !== 'playing') {
      this.keys.clear();
      this.virtualStrafe = 0;
      this.virtualForward = 0;
      this.virtualSprint = false;
      this.holdingBreath = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.callbacks.onModeChange(next);
    this.emitHud();
  }

  private triggerScreamer(): void {
    if (this.screamerActive) return;
    this.screamerActive = true;
    this.screamerTimer = SCREAMER_DURATION_SEC;
    this.albasty.mode = 'screamer';
    this.albasty.caught = true;
    this.holdingBreath = false;
    this.keys.clear();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.audio.unlockAndAttach(
      this.tower.exitAnchor,
      this.tower.upperSlitAnchor,
      this.albastyRig.root
    );
    this.audio.playScreamer();
    this.emitHud();
  }

  private syncAlbastyTransform(): void {
    const pos = pointOnSpiral(this.albasty.u, this.albasty.radius);
    this.albastyRig.root.position.set(pos.x, pos.y, pos.z);
    // Tangent along spiral pointing in her direction of movement (or toward player when chasing)
    const targetU =
      this.albasty.mode === 'chase'
        ? this.playerU
        : this.albasty.u + this.albasty.dir * 0.45;
    const lookTarget = pointOnSpiral(targetU, this.albasty.radius);
    this.albastyRig.root.lookAt(lookTarget.x, pos.y, lookTarget.z);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
  }

  private onBlur = (): void => {
    this.keys.clear();
    this.virtualStrafe = 0;
    this.virtualForward = 0;
    this.virtualSprint = false;
    this.draggingLook = false;
    this.holdingBreath = false;
  };

  private onVisibility = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.virtualStrafe = 0;
      this.virtualForward = 0;
      this.virtualSprint = false;
      this.draggingLook = false;
      this.holdingBreath = false;
    }
  };

  private onPointerLockChange = (): void => {
    const wasLocked = this.pointerLocked;
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (wasLocked && !this.pointerLocked) {
      this.lastPointerLockExitMs = performance.now();
    }
    this.emitHud();
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.mode !== 'playing' || this.screamerActive || this.touchControlsEnabled) return;
    this.audio.unlockAndAttach(
      this.tower.exitAnchor,
      this.tower.upperSlitAnchor,
      this.albastyRig.root
    );
    this.draggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (!this.pointerLocked) {
      safeRequestPointerLock(this.renderer.domElement, this.lastPointerLockExitMs);
    }
  };

  private onMouseUp = (): void => {
    this.draggingLook = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.mode !== 'playing' || this.screamerActive) return;
    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX || 0;
      dy = e.movementY || 0;
    } else if (this.draggingLook) {
      dx = e.clientX - this.lastPointerX;
      dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else {
      return;
    }
    const sens = 0.0024;
    this.playerYaw -= dx * sens;
    this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - dy * sens, -1.2, 1.15);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (this.mode === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startNewRun(true);
      }
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (this.screamerActive) return;
      e.preventDefault();
      if (this.mode === 'playing') this.setMode('paused');
      else if (this.mode === 'paused') this.setMode('playing');
      return;
    }
    if (code === 'KeyM' && !e.repeat) {
      this.setMuted(!this.audio.isMuted());
      return;
    }
    if (this.mode !== 'playing' || this.screamerActive) return;

    this.keys.add(code);
    this.audio.unlockAndAttach(
      this.tower.exitAnchor,
      this.tower.upperSlitAnchor,
      this.albastyRig.root
    );

    if (e.repeat) return;

    if (code === 'KeyF') {
      if (this.battery > 0) {
        this.flashlightOn = !this.flashlightOn;
        this.audio.playFlashlightClick(this.flashlightOn);
      } else {
        this.audio.playFlashlightClick(false);
      }
      this.emitHud();
    } else if (code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyC') {
      // Prevent standing up inside a low crouch-only crevice ceiling
      if (this.crouching && this.inLowNiche) {
        return;
      }
      this.crouching = !this.crouching;
      this.emitHud();
    } else if (code === 'Space') {
      e.preventDefault();
      if (this.breath > 6 && this.breathDepletedCooldown <= 0) {
        this.holdingBreath = true;
        this.emitHud();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Space') {
      this.holdingBreath = false;
      this.emitHud();
    }
  };

  private handleResize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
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
    const now = performance.now();
    const dt = clampDt((now - this.lastFrameMs) / 1000);
    this.lastFrameMs = now;
    this.elapsed += dt;

    // Gentle floating dust motes recycled near the player's current floor
    const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.dustPositions.length / 3; i++) {
      this.dustPositions[i * 3 + 1] -= 0.14 * dt;
      if (this.dustPositions[i * 3 + 1] < this.floorY - 4.5) {
        this.dustPositions[i * 3 + 1] = this.floorY + 6.5;
      }
    }
    posAttr.needsUpdate = true;

    this.tower.update(dt, this.elapsed, this.playerU);

    if (this.mode === 'title') {
      const sway = Math.sin(this.elapsed * 0.35) * 0.14;
      const tx = Math.cos(START_U) * START_RADIUS;
      const tz = Math.sin(START_U) * START_RADIUS;
      const ty = floorHeightAtU(START_U) + 1.85;
      this.camera.position.set(tx, ty, tz);
      this.camera.rotation.set(-0.36, 0.44 + sway, 0);
      this.flashlight.intensity = 11.5 + Math.sin(this.elapsed * 1.9) * 1.0;
      this.albastyRig.root.visible = false;
    } else if (this.mode === 'playing') {
      this.albastyRig.root.visible = true;
      if (this.screamerActive) {
        this.updateScreamer(dt);
      } else {
        this.updateGameplay(dt);
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private updateScreamer(dt: number): void {
    this.screamerTimer = Math.max(0, this.screamerTimer - dt);
    const t = 1 - this.screamerTimer / SCREAMER_DURATION_SEC;

    // Violent camera shake & strobe crimson light
    const shakeAmp = (1 - t * 0.4) * 0.12;
    this.camera.position.set(
      this.playerX + Math.sin(this.elapsed * 73) * shakeAmp,
      this.visualY + Math.cos(this.elapsed * 64) * shakeAmp,
      this.playerZ + Math.sin(this.elapsed * 58) * shakeAmp
    );
    this.camera.rotation.set(
      this.playerPitch + Math.sin(this.elapsed * 59) * 0.08,
      this.playerYaw + Math.cos(this.elapsed * 67) * 0.09,
      Math.sin(this.elapsed * 51) * 0.07
    );

    // Frame Albasty's painted screaming face, eyes, and claws menacingly in front of camera
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.albastyRig.root.position
      .copy(this.camera.position)
      .addScaledVector(forward, 0.88 + Math.sin(this.elapsed * 42) * 0.04);
    this.albastyRig.root.position.y -= 2.02;
    this.albastyRig.root.lookAt(
      this.camera.position.x,
      this.albastyRig.root.position.y,
      this.camera.position.z
    );
    this.albastyRig.updateAnimation(dt, 'screamer', this.elapsed);

    const strobe = Math.sin(this.elapsed * 55) > 0 ? 1 : 0.35;
    this.screamerLight.intensity = 10 * strobe;
    this.screamerFlash = 0.25 + 0.38 * strobe;
    this.flashlight.intensity = 22 * strobe;

    this.emitHud();

    if (this.screamerTimer <= 0) {
      this.screamerLight.intensity = 0;
      this.screamerFlash = 0;
      this.setMode('gameover');
    }
  }

  private updateGameplay(dt: number): void {
    this.elapsedRunSec += dt;
    this.breathDepletedCooldown = Math.max(0, this.breathDepletedCooldown - dt);

    let forward = this.virtualForward;
    let strafe = this.virtualStrafe;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;

    const rawMag = Math.hypot(forward, strafe);
    let moving = false;
    let running = false;
    if (rawMag > 0.05) {
      moving = true;
      const moveScale = Math.min(1, rawMag);
      forward /= rawMag;
      strafe /= rawMag;
      running =
        (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint) &&
        !this.crouching &&
        this.stamina > 8;
      const baseSpeed = this.crouching
        ? SPIRAL_CROUCH_SPEED
        : running
          ? SPIRAL_RUN_SPEED
          : SPIRAL_WALK_SPEED;
      const speed = baseSpeed * moveScale;

      const sinY = Math.sin(this.playerYaw);
      const cosY = Math.cos(this.playerYaw);
      const dx = (-sinY * forward + cosY * strafe) * speed * dt;
      const dz = (-cosY * forward - sinY * strafe) * speed * dt;

      const moved = moveOnSpiral(
        { x: this.playerX, z: this.playerZ, u: this.playerU },
        dx,
        dz,
        this.crouching
      );
      this.playerX = moved.x;
      this.playerZ = moved.z;
      this.playerU = moved.u;
      this.floorY = moved.y;
      this.inNiche = moved.inNiche;
      this.inLowNiche = moved.inLowNiche;
      this.blockedByLowLintel = moved.blockedByLowLintel;
      this.onRottenStep = moved.onRottenStep;

      if (this.inNiche && !this.wasInNiche) {
        this.timesHidden += 1;
      }
      this.wasInNiche = this.inNiche;

      this.walkBobPhase += speed * dt * 2.3;
      this.footstepAccum += speed * dt;
      const stride = running ? 1.95 : 1.55;
      if (this.footstepAccum >= stride) {
        this.footstepAccum = 0;
        this.audio.playFootstep(
          this.onRottenStep ? 'rotten' : 'stone',
          this.crouching ? 0.28 : running ? 1.0 : 0.65
        );
      }

      if (moved.reachedExit) {
        const isBest = this.bestTimeSec === null || this.elapsedRunSec < this.bestTimeSec;
        if (isBest) this.bestTimeSec = this.elapsedRunSec;
        this.callbacks.onExitReached(this.elapsedRunSec);
        this.setMode('victory');
        return;
      }
    }

    // Collect spare batteries when walking past them
    for (const bp of this.tower.batteryPickups) {
      if (!bp.collected && Math.abs(bp.u - this.playerU) < 0.26) {
        bp.collected = true;
        this.batteriesCollected += 1;
        this.battery = Math.min(100, this.battery + 40);
        this.audio.playBatteryPickup();
        this.emitHud();
      }
    }

    // Breath holding mechanic (running out forces a loud gasp that draws Albasty!)
    let breathDepletedGasp = false;
    if (this.holdingBreath) {
      this.breath = Math.max(0, this.breath - BREATH_DRAIN_PER_SEC * dt);
      if (this.breath <= 0) {
        this.holdingBreath = false;
        this.breathDepletedCooldown = 2.2;
        breathDepletedGasp = true;
        this.audio.playGasp();
      }
    } else {
      this.breath = Math.min(100, this.breath + BREATH_RECOVER_PER_SEC * dt);
    }

    // Stamina & slower flashlight drain tuned for 18-floor survival descent
    this.stamina = updateStamina(this.stamina, running, moving, dt);
    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - BATTERY_DRAIN_PER_SEC * dt);
      if (this.battery <= 0) {
        this.flashlightOn = false;
        this.audio.playFlashlightClick(false);
      }
    }

    // Step Albasty patrolling UP & DOWN across the spiral tower
    const playerR = Math.hypot(this.playerX, this.playerZ);
    this.albasty = stepAlbastyOnSpiral(this.albasty, {
      playerU: this.playerU,
      playerRadius: playerR,
      inNiche: this.inNiche,
      holdingBreath: this.holdingBreath,
      breathDepletedGasp,
      flashlightOn: this.flashlightOn,
      running,
      moving,
      crouching: this.crouching,
      onRottenStep: this.onRottenStep,
      dt,
    });

    this.syncAlbastyTransform();
    const aPos = this.albastyRig.root.position;
    this.albastyDist = Math.hypot(aPos.x - this.playerX, aPos.y - this.floorY, aPos.z - this.playerZ);
    this.albastyRig.updateAnimation(dt, this.albasty.mode, this.elapsed);

    // Spatial dread loops: distance & breath-hold reactive heartbeat, footsteps, comb, approach & retreat cues
    this.audio.updateHorrorLoops(
      dt,
      this.albastyDist,
      this.albasty.mode,
      this.holdingBreath,
      this.albastyRig.root,
      this.breath
    );

    if (this.albasty.caught) {
      this.triggerScreamer();
      return;
    }

    // Smooth grounded eye height + subtle panic tremor when Albasty is right beside you
    const eyeOffset = this.crouching ? EYE_HEIGHT_CROUCH : EYE_HEIGHT_STAND;
    this.visualY = THREE.MathUtils.damp(this.visualY, this.floorY + eyeOffset, 10, dt);
    const bob = moving ? Math.sin(this.walkBobPhase) * (running ? 0.055 : 0.028) : 0;
    const panicShake =
      this.albasty.mode === 'chase' && this.albastyDist < 6.5
        ? (1 - this.albastyDist / 6.5) * 0.032
        : 0;

    this.camera.position.set(
      this.playerX + Math.sin(this.elapsed * 37) * panicShake,
      this.visualY + bob + Math.cos(this.elapsed * 41) * panicShake,
      this.playerZ
    );
    this.camera.rotation.set(this.playerPitch, this.playerYaw, 0);

    // Low-battery & chase ominous flashlight flicker
    if (this.flashlightOn) {
      const lowBatFlicker =
        this.battery < 16 && Math.sin(this.elapsed * 29) > 0.68 ? 0.25 : 1.0;
      const fearFlicker =
        this.albasty.mode === 'chase' && this.albastyDist < 5.5 && Math.sin(this.elapsed * 33) > 0.72
          ? 0.45
          : 1.0;
      this.flashlight.intensity = 11.5 * lowBatFlicker * fearFlicker;
    } else {
      this.flashlight.intensity = 0;
    }

    this.hudAccum += dt;
    if (this.hudAccum >= 0.1) {
      this.hudAccum = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate({
      mode: this.mode,
      tier: tierAtU(this.playerU),
      totalTiers: TIERS,
      progressPct: getProgressPercent(this.playerU),
      battery: Math.round(this.battery),
      flashlightOn: this.flashlightOn,
      stamina: Math.round(this.stamina),
      breath: Math.round(this.breath),
      holdingBreath: this.holdingBreath,
      crouching: this.crouching,
      inNiche: this.inNiche,
      inLowNiche: this.inLowNiche,
      blockedByLowLintel: this.blockedByLowLintel,
      onRottenStep: this.onRottenStep,
      pointerLocked: this.pointerLocked,
      muted: this.audio.isMuted(),
      elapsedSec: this.elapsedRunSec,
      batteriesCollected: this.batteriesCollected,
      timesHidden: this.timesHidden,
      albastyDist: Number(this.albastyDist.toFixed(1)),
      albastyMode: this.albasty.mode,
      suspicion: Math.round(this.albasty.suspicion),
      screamerActive: this.screamerActive,
      screamerFlash: this.screamerFlash,
      exitReached: this.mode === 'victory',
      bestTimeSec: this.bestTimeSec,
      isSoftwareGl: this.isSoftwareGl,
      fogFarMeters: Number(this.computeFogFar(this.fogDensity).toFixed(1)),
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindEvents();
    this.audio.dispose();
    this.albastyRig.dispose();
    this.tower.dispose();
    this.textures.dispose();
    this.dustPoints.geometry.dispose();
    (this.dustPoints.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export { MAX_U };
