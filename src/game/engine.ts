import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { safeRequestPointerLock } from './pointerLock';
import {
  EndRunSnapshot,
  GameMode,
  GraphicsQuality,
  HudSnapshot,
  InteractableHint,
  PlayerStance,
  QUALITY_PRESETS,
  SubtitleCue,
} from './types';
import {
  AlbastyAIMemory,
  PLAYER_RADIUS,
  EYE_HEIGHT_STAND,
  EYE_HEIGHT_CROUCH,
  WALK_SPEED,
  RUN_SPEED,
  CROUCH_SPEED,
  clampDt,
  computeDetectionScore,
  computeNoiseRadius,
  createInitialAlbastyAI,
  getAlbastySpeed,
  resolveCollisions,
  stepAlbastyAI,
  updateBattery,
  updateBreath,
  updateStamina,
} from './rules';
import { createBuranaTextures, BuranaTexturePack } from './textures';
import { buildBuranaWorld, BuranaWorld, WorldInteractable } from './worldBurana';
import { createAlbastyModel, AlbastyRig } from './albarstyModel';
import { HorrorAudioEngine } from './audio';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onModeChange: (mode: GameMode) => void;
  onRunFinished: (endRun: EndRunSnapshot) => void;
  onTabletRead: () => void;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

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

export class BuranaEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private isSoftwareGl: boolean;
  private textures: BuranaTexturePack;
  private world: BuranaWorld;
  private albasty: AlbastyRig;
  private audio: HorrorAudioEngine;
  private keyLight: THREE.DirectionalLight;
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private dustPoints: THREE.Points;
  private dustPositions: Float32Array;
  private resizeObserver: ResizeObserver;

  private frameId = 0;
  private lastFrameMs = 0;
  private disposed = false;
  private elapsed = 0;
  private hudThrottleAccum = 0;
  private footstepAccum = 0;
  private whisperTextCooldown = 10;
  private randomScareCooldown = 28;

  // Game state
  private mode: GameMode = 'title';
  private quality: GraphicsQuality = 'medium';
  private playerX = 0;
  private playerZ = 17.5;
  private playerY = EYE_HEIGHT_STAND;
  private playerYaw = 0; // 0 faces -Z (Burana Tower!)
  private playerPitch = 0.04;
  private stance: PlayerStance = 'standing';
  private flashlightOn = true;
  private battery = 100;
  private spareBatteries = 0;
  private batteriesCollected = 0;
  private stamina = 100;
  private breath = 100;
  private holdingBreath = false;
  private noiseLevel = 0;
  private hairCollected = false;
  private tabletRead = false;
  private timesHidden = 0;
  private lives = 2;
  private readonly maxLives = 2;
  private caughtCount = 0;
  private maxSuspicion = 0;
  private runElapsedSec = 0;
  private invulnTimer = 0;
  private hurtFlash = 0;
  private jumpscareAlpha = 0;
  private trauma = 0;
  private endRun: EndRunSnapshot | null = null;
  private activeHint: InteractableHint | null = null;
  private subtitle: SubtitleCue | null = null;
  private batteryLowWarned = false;
  private bestTimeSec: number | null = null;

  // Albasty AI
  private ai: AlbastyAIMemory = createInitialAlbastyAI();
  private albastyX = 0.2;
  private albastyZ = 0.6;
  private albastyYaw = 0;
  private wardrobeDoorOpen = 0;

  // Input
  private keys = new Set<string>();
  private pointerLocked = false;
  private lastPointerLockExitMs = 0;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private walkBobPhase = 0;

  constructor(
    container: HTMLElement,
    initialQuality: GraphicsQuality,
    initialMuted: boolean,
    bestTimeSec: number | null,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.quality = initialQuality;
    this.bestTimeSec = bestTimeSec;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'burana-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1320);
    this.scene.fog = new THREE.FogExp2(0x0c1320, QUALITY_PRESETS[initialQuality].fogDensity + 0.006);

    // Subtle studio reflection map so metallic brass/comb catch highlights without washing out night darkness
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.26;
    pmrem.dispose();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.12, 160);
    this.camera.rotation.order = 'YXZ';

    // Moody midnight lighting rig: cool silver moonlight vs dark steppe ground
    const hemi = new THREE.HemisphereLight(0x526e9e, 0x1c1814, 0.36);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0x93b4e8, 0.86);
    this.keyLight.position.set(16, 26, -24);
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 85;
    this.keyLight.shadow.camera.left = -24;
    this.keyLight.shadow.camera.right = 24;
    this.keyLight.shadow.camera.top = 24;
    this.keyLight.shadow.camera.bottom = -24;
    this.scene.add(this.keyLight);

    // Subtle back/rim separation light
    const rim = new THREE.DirectionalLight(0x415678, 0.22);
    rim.position.set(-18, 12, 24);
    this.scene.add(rim);

    // Strong dramatic player flashlight slicing through the night
    this.flashlight = new THREE.SpotLight(0xfff0cf, 38, 28, Math.PI / 5.2, 0.52, 1.45);
    this.flashlight.position.set(0.16, -0.14, 0.05);
    this.flashlightTarget = new THREE.Object3D();
    this.flashlightTarget.position.set(0.05, -0.12, -5.5);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;
    this.scene.add(this.camera);

    // Build textures, world, and Albasty rig
    this.textures = createBuranaTextures(this.renderer);
    this.world = buildBuranaWorld(this.textures);
    this.scene.add(this.world.group);

    this.albasty = createAlbastyModel(this.textures);
    this.albasty.root.position.set(this.albastyX, 0, this.albastyZ);
    this.scene.add(this.albasty.root);

    // Floating moonlit dust motes / mist particles (pre-allocated)
    const maxDust = 150;
    this.dustPositions = new Float32Array(maxDust * 3);
    for (let i = 0; i < maxDust; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 32;
      this.dustPositions[i * 3 + 1] = 0.4 + Math.random() * 5.2;
      this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xcbd5e5,
      size: 0.085,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.scene.add(this.dustPoints);

    // Audio
    this.audio = new HorrorAudioEngine();
    this.audio.setMuted(initialMuted);

    // Optional post-processing composer (GPU High quality only)
    this.setupComposer(width, height);
    this.applyQuality(initialQuality);
    this.handleResize(width, height);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.bindEvents();
    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        this.handleResize(entry.contentRect.width, entry.contentRect.height);
      }
    });
    this.resizeObserver.observe(container);

    // Start render loop
    document.body.dataset.state = 'title';
    this.lastFrameMs = performance.now();
    this.emitHud();
    this.scheduleNextFrame();
  }

  private setupComposer(width: number, height: number): void {
    if (this.isSoftwareGl) return;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, width / 2), Math.max(1, height / 2)),
      0.32,
      0.45,
      0.86
    );
    this.composer.addPass(this.bloomPass);
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const preset = QUALITY_PRESETS[quality];

    const effectiveShadows = !this.isSoftwareGl && preset.enableShadows;
    this.renderer.shadowMap.enabled = effectiveShadows;
    this.keyLight.castShadow = effectiveShadows;
    if (effectiveShadows) {
      this.keyLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
    }

    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap);
    this.renderer.setPixelRatio(dpr);

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = preset.fogDensity + 0.006;
    }
    this.dustPoints.geometry.setDrawRange(0, preset.dustCount);
    this.handleResize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight
    );
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
    this.emitHud();
  }

  public startNewRun(fromUserGesture = true): void {
    if (fromUserGesture) {
      this.audio.unlock();
    }
    this.keys.clear();
    this.draggingLook = false;
    this.playerX = 0;
    this.playerZ = 17.5;
    this.playerY = EYE_HEIGHT_STAND;
    this.playerYaw = 0;
    this.playerPitch = 0.04;
    this.stance = 'standing';
    this.flashlightOn = true;
    this.battery = 100;
    this.spareBatteries = 0;
    this.batteriesCollected = 0;
    this.stamina = 100;
    this.breath = 100;
    this.holdingBreath = false;
    this.noiseLevel = 0;
    this.hairCollected = false;
    this.timesHidden = 0;
    this.lives = this.maxLives;
    this.caughtCount = 0;
    this.maxSuspicion = 0;
    this.runElapsedSec = 0;
    this.invulnTimer = 0;
    this.hurtFlash = 0;
    this.jumpscareAlpha = 0;
    this.trauma = 0;
    this.endRun = null;
    this.batteryLowWarned = false;
    this.whisperTextCooldown = 11;
    this.randomScareCooldown = 28;
    this.wardrobeDoorOpen = 0;

    // Reset world pickups
    for (const item of this.world.interactables) {
      item.collected = false;
      item.mesh.visible = true;
    }
    this.world.hairGlowLight.intensity = 3.2;

    // Reset Albasty to Burana chamber
    this.ai = createInitialAlbastyAI();
    this.albastyX = 0.2;
    this.albastyZ = 0.6;
    this.albastyYaw = 0;
    this.albasty.root.position.set(this.albastyX, 0, this.albastyZ);
    this.albasty.root.scale.setScalar(1);
    this.albasty.root.visible = true;

    this.setMode('playing');
    this.showSubtitle('bakai', 'intro', 6.5);
    this.camera.position.set(this.playerX, this.playerY, this.playerZ);
    this.camera.rotation.set(this.playerPitch, this.playerYaw, 0);
    this.flashlight.intensity = 38;
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
  }

  public setMode(next: GameMode): void {
    this.mode = next;
    document.body.dataset.state =
      next === 'victory' || next === 'gameover'
        ? 'gameover'
        : next === 'inventory'
          ? 'paused'
          : next;

    if (next !== 'playing') {
      this.keys.clear();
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

  public useSpareBattery(): void {
    if (this.spareBatteries <= 0 || this.battery >= 99) return;
    this.spareBatteries -= 1;
    this.battery = Math.min(100, this.battery + 65);
    this.batteryLowWarned = false;
    this.audio.playPickup(false);
    this.showSubtitle('player', 'batteryUsed', 3.2);
    this.emitHud();
  }

  public triggerInteract(): void {
    if (this.mode !== 'playing') return;
    if (this.stance === 'hidden') {
      this.toggleWardrobe();
      return;
    }
    if (!this.activeHint) return;
    const item = this.world.interactables.find((i) => i.id === this.activeHint?.id);
    if (!item || item.collected) return;

    if (item.kind === 'wardrobe') {
      this.toggleWardrobe();
    } else if (item.kind === 'battery') {
      item.collected = true;
      item.mesh.visible = false;
      this.spareBatteries += 1;
      this.batteriesCollected += 1;
      this.audio.playPickup(false);
      this.showSubtitle('player', 'batteryFound', 3.8);
    } else if (item.kind === 'tablet') {
      this.tabletRead = true;
      this.audio.playPickup(false);
      this.callbacks.onTabletRead();
      this.showSubtitle('player', 'tabletReadCue', 5.0);
    } else if (item.kind === 'hair_strand') {
      item.collected = true;
      item.mesh.visible = false;
      this.world.hairGlowLight.intensity = 0;
      this.hairCollected = true;
      this.ai.state = 'banished';
      this.audio.playPickup(true);
      this.showSubtitle('player', 'hairTaken', 4.5);
      this.trauma = 0.65;

      // Finish Stage 1 immediately with celebratory beat
      const isNewBest = this.bestTimeSec === null || this.runElapsedSec < this.bestTimeSec;
      if (isNewBest) this.bestTimeSec = this.runElapsedSec;
      this.endRun = {
        outcome: 'victory',
        elapsedSec: this.runElapsedSec,
        bestTimeSec: this.bestTimeSec,
        timesHidden: this.timesHidden,
        batteriesCollected: this.batteriesCollected,
        tabletRead: this.tabletRead,
        caughtCount: this.caughtCount,
        maxSuspicion: Math.round(this.maxSuspicion),
      };
      this.setMode('victory');
      this.callbacks.onRunFinished(this.endRun);
    }
    this.emitHud();
  }

  private toggleWardrobe(): void {
    if (this.stance === 'hidden') {
      // Exit wardrobe
      this.stance = 'standing';
      this.holdingBreath = false;
      this.playerX = this.world.wardrobeExitPos.x;
      this.playerZ = this.world.wardrobeExitPos.z;
      this.wardrobeDoorOpen = 1.0;
      this.audio.playWardrobeCreak(false);
    } else {
      // Enter wardrobe
      this.stance = 'hidden';
      this.timesHidden += 1;
      this.ai.wardrobeMemoryCount += 1;
      // If Albasty is chasing or has high suspicion & line of sight, she saw you enter!
      const dist = Math.hypot(this.albastyX - this.playerX, this.albastyZ - this.playerZ);
      if (this.ai.state === 'chase' || (this.ai.suspicion > 45 && dist < 11)) {
        this.ai.sawPlayerEnterWardrobe = true;
      }
      this.playerX = this.world.wardrobeHidePos.x;
      this.playerZ = this.world.wardrobeHidePos.z;
      this.playerYaw = this.world.wardrobeHideYaw;
      this.playerPitch = 0.0;
      this.flashlightOn = false;
      this.wardrobeDoorOpen = 0.85;
      this.audio.playWardrobeCreak(true);

      if (this.ai.wardrobeMemoryCount >= 2) {
        this.showSubtitle('bakai', 'albarstyWardrobe', 4.5);
      }
    }
  }

  private showSubtitle(speaker: SubtitleCue['speaker'], textKey: string, durationSec: number): void {
    this.subtitle = {
      id: `${textKey}_${Math.random().toString(36).slice(2, 7)}`,
      speaker,
      textKey,
      expiresAt: this.elapsed + durationSec,
    };
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.addEventListener('mousedown', this.onCanvasMouseDown);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.removeEventListener('mousedown', this.onCanvasMouseDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.draggingLook = false;
    this.holdingBreath = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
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

  private onCanvasMouseDown = (e: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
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
    if (this.mode !== 'playing') return;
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
    if (this.stance === 'hidden') {
      // Allow subtle peek head turn inside the wardrobe slats
      this.playerYaw = THREE.MathUtils.clamp(
        this.playerYaw - dx * sens * 0.45,
        this.world.wardrobeHideYaw - 0.52,
        this.world.wardrobeHideYaw + 0.52
      );
      this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - dy * sens * 0.45, -0.35, 0.35);
    } else {
      this.playerYaw -= dx * sens;
      this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - dy * sens, -1.15, 1.15);
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    if (this.mode === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startNewRun();
      }
      return;
    }

    if (code === 'Tab') {
      e.preventDefault();
      if (this.mode === 'playing') this.setMode('inventory');
      else if (this.mode === 'inventory') this.setMode('playing');
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.mode === 'playing') {
        e.preventDefault();
        this.setMode('paused');
      } else if (this.mode === 'paused' || this.mode === 'inventory') {
        e.preventDefault();
        this.setMode('playing');
      }
      return;
    }

    if (code === 'KeyM' && !e.repeat) {
      this.setMuted(!this.audio.isMuted());
      return;
    }

    if (this.mode !== 'playing') return;

    this.keys.add(code);
    this.audio.unlock();

    if (e.repeat) return;

    if (code === 'KeyF') {
      if (this.battery > 0 && this.stance !== 'hidden') {
        this.flashlightOn = !this.flashlightOn;
        this.audio.playFlashlightClick(this.flashlightOn);
        this.emitHud();
      } else {
        this.audio.playFlashlightClick(false);
      }
    } else if (code === 'KeyE') {
      this.triggerInteract();
    } else if (code === 'Space') {
      e.preventDefault();
      if (this.stance === 'hidden' && this.breath > 8) {
        this.holdingBreath = true;
      }
    } else if (code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyC') {
      if (this.stance !== 'hidden') {
        this.stance = this.stance === 'crouching' ? 'standing' : 'crouching';
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Space') {
      this.holdingBreath = false;
    }
  };

  private handleResize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w / 2, h / 2);
    }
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

    // Gentle drifting steppe mist particles
    const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.dustPositions.length / 3; i++) {
      this.dustPositions[i * 3] += Math.sin(this.elapsed * 0.35 + i) * 0.08 * dt;
      this.dustPositions[i * 3 + 1] += Math.cos(this.elapsed * 0.5 + i * 0.7) * 0.04 * dt;
      if (this.dustPositions[i * 3] > 16) this.dustPositions[i * 3] = -16;
      if (this.dustPositions[i * 3] < -16) this.dustPositions[i * 3] = 16;
    }
    posAttr.needsUpdate = true;

    this.world.update(dt, this.elapsed);

    if (this.mode === 'title') {
      // Live world camera tour framing full moonlit Burana Tower + glowing arch + yurt
      const orbitAngle = this.elapsed * 0.12 + 0.36;
      const dist = 25.0;
      this.camera.position.set(
        Math.sin(orbitAngle) * dist,
        5.1 + Math.sin(this.elapsed * 0.25) * 0.4,
        Math.cos(orbitAngle) * dist + 2.8
      );
      this.camera.lookAt(0, 7.6, 1.0);
      this.flashlight.intensity = 0;
      this.albasty.updateAnimation(dt, 'combing', this.elapsed);
      this.albasty.root.position.set(0.2, 0, 0.8);
    } else if (this.mode === 'playing') {
      this.updateGameplay(dt);
    } else {
      // Keep audio softened in paused/inventory/end screens
      this.audio.updateSpatial({
        dt,
        playerX: this.playerX,
        playerZ: this.playerZ,
        playerYaw: this.playerYaw,
        albastyX: this.albastyX,
        albastyZ: this.albastyZ,
        albastyActive: false,
        albastyState: this.ai.state,
        suspicion: 0,
        paused: true,
      });
    }

    // Render frame
    const useComposer =
      !this.isSoftwareGl &&
      this.composer !== null &&
      QUALITY_PRESETS[this.quality].enablePostProcessing;
    if (useComposer && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.scheduleNextFrame();
  };

  private updateGameplay(dt: number): void {
    this.runElapsedSec += dt;
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.9);
    this.jumpscareAlpha = Math.max(0, this.jumpscareAlpha - dt * 1.35);
    this.trauma = Math.max(0, this.trauma - dt * 1.6);

    if (this.subtitle && this.elapsed >= this.subtitle.expiresAt) {
      this.subtitle = null;
    }

    // Wardrobe door spring damping
    this.wardrobeDoorOpen = THREE.MathUtils.damp(this.wardrobeDoorOpen, 0, 5.5, dt);
    this.world.wardrobeDoorLeft.rotation.y = -this.wardrobeDoorOpen * 0.9;
    this.world.wardrobeDoorRight.rotation.y = this.wardrobeDoorOpen * 0.9;

    // 1. Player Movement
    let moveSpeed = 0;
    let running = false;
    const isHidden = this.stance === 'hidden';

    if (!isHidden) {
      let forward = 0;
      let strafe = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;

      const mag = Math.hypot(forward, strafe);
      if (mag > 0) {
        forward /= mag;
        strafe /= mag;
        running =
          (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
          this.stance === 'standing' &&
          this.stamina > 8;
        const speed =
          this.stance === 'crouching'
            ? CROUCH_SPEED
            : running
              ? RUN_SPEED
              : WALK_SPEED;
        moveSpeed = speed;

        const sinY = Math.sin(this.playerYaw);
        const cosY = Math.cos(this.playerYaw);
        const vx = (-sinY * forward + cosY * strafe) * speed;
        const vz = (-cosY * forward - sinY * strafe) * speed;

        const resolved = resolveCollisions(
          { x: this.playerX + vx * dt, z: this.playerZ + vz * dt },
          PLAYER_RADIUS,
          this.world.wallBoxes,
          this.world.circleColliders,
          this.world.worldRadius
        );
        this.playerX = resolved.x;
        this.playerZ = resolved.z;

        // Gait-synced footstep bob & audio
        this.walkBobPhase += speed * dt * 2.1;
        this.footstepAccum += speed * dt;
        const stepStride = running ? 2.1 : 1.7;
        if (this.footstepAccum >= stepStride) {
          this.footstepAccum = 0;
          const insideStone =
            Math.abs(this.playerX) < 4.5 && Math.abs(this.playerZ) < 4.6;
          this.audio.playFootstep(
            insideStone ? 'stone' : 'earth',
            this.stance === 'crouching' ? 0.25 : running ? 1.0 : 0.6
          );
        }
      }
    }

    // 2. Stamina, Battery, Breath
    this.stamina = updateStamina(this.stamina, running, moveSpeed > 0.1, dt);
    const batRes = updateBattery(this.battery, this.flashlightOn, dt);
    this.battery = batRes.battery;
    if (batRes.forcedOff) {
      this.flashlightOn = false;
      this.audio.playFlashlightClick(false);
    }
    if (this.battery < 22 && !this.batteryLowWarned && this.flashlightOn) {
      this.batteryLowWarned = true;
      this.showSubtitle('player', 'batteryLow', 3.5);
    }

    const breathRes = updateBreath(this.breath, this.holdingBreath, isHidden, dt);
    this.breath = breathRes.breath;
    if (breathRes.exhausted) {
      this.holdingBreath = false;
    }

    // Camera height & bob + trauma shake
    const targetY =
      this.stance === 'hidden'
        ? 1.46
        : this.stance === 'crouching'
          ? EYE_HEIGHT_CROUCH
          : EYE_HEIGHT_STAND;
    this.playerY = THREE.MathUtils.damp(this.playerY, targetY, 8.5, dt);
    const bobOffset =
      moveSpeed > 0.1 && !isHidden ? Math.sin(this.walkBobPhase) * (running ? 0.06 : 0.032) : 0;
    const shake = this.trauma * this.trauma * 0.12;
    this.camera.position.set(
      this.playerX + (Math.random() - 0.5) * shake,
      this.playerY + bobOffset + (Math.random() - 0.5) * shake,
      this.playerZ
    );
    this.camera.rotation.set(
      this.playerPitch + (Math.random() - 0.5) * shake * 0.5,
      this.playerYaw + (Math.random() - 0.5) * shake * 0.5,
      0
    );

    // Subtle flashlight flicker when battery low
    if (this.flashlightOn) {
      const flicker =
        this.battery < 20 && Math.sin(this.elapsed * 26) > 0.72 ? 0.3 : 1.0;
      this.flashlight.intensity = 38 * flicker;
    } else {
      this.flashlight.intensity = 0;
    }

    // 3. Noise & Detection & Albasty AI
    const noiseRadius = computeNoiseRadius({
      moveSpeed,
      stance: this.stance,
      running,
      flashlightOn: this.flashlightOn,
      holdingBreath: this.holdingBreath,
    });
    this.noiseLevel = Math.min(100, (noiseRadius / 14.5) * 100);

    const dxP = this.playerX - this.albastyX;
    const dzP = this.playerZ - this.albastyZ;
    const distToAlbasty = Math.hypot(dxP, dzP);

    const forwardAX = Math.sin(this.albastyYaw);
    const forwardAZ = Math.cos(this.albastyYaw);
    const dot = distToAlbasty > 0.01 ? (dxP * forwardAX + dzP * forwardAZ) / distToAlbasty : 1;
    const inVisionCone = dot > 0.25;
    const hasLoS = this.checkLineOfSight(this.albastyX, this.albastyZ, this.playerX, this.playerZ);

    const detectionScore = computeDetectionScore({
      distance: distToAlbasty,
      inVisionCone,
      hasLineOfSight: hasLoS,
      stance: this.stance,
      flashlightOn: this.flashlightOn,
      noiseRadius,
      holdingBreath: this.holdingBreath,
      wardrobeMemoryCount: this.ai.wardrobeMemoryCount,
    });

    // Pick Albasty navigation target
    const wp = this.world.patrolWaypoints[this.ai.waypointIndex % this.world.patrolWaypoints.length];
    let targetX = wp.x;
    let targetZ = wp.z;
    if (
      (this.ai.state === 'investigate' || this.ai.state === 'chase' || this.ai.state === 'search') &&
      this.ai.lastKnownTarget
    ) {
      targetX = this.ai.lastKnownTarget.x;
      targetZ = this.ai.lastKnownTarget.z;
    }

    const toTX = targetX - this.albastyX;
    const toTZ = targetZ - this.albastyZ;
    const distToTarget = Math.hypot(toTX, toTZ);

    this.ai = stepAlbastyAI(
      this.ai,
      { x: this.playerX, z: this.playerZ },
      {
        dt,
        distanceToPlayer: distToAlbasty,
        detectionScore,
        playerHidden: isHidden,
        playerHoldingBreath: this.holdingBreath,
        wardrobePos: this.world.wardrobeFrontVec,
        reachedTarget: distToTarget < 1.15,
        hairCollected: this.hairCollected,
      },
      this.world.patrolWaypoints.length
    );

    this.maxSuspicion = Math.max(this.maxSuspicion, this.ai.suspicion);

    // Move Albasty smoothly toward target
    const aSpeed = getAlbastySpeed(this.ai.state);
    if (aSpeed > 0 && distToTarget > 0.2) {
      const stepX = (toTX / distToTarget) * aSpeed * dt;
      const stepZ = (toTZ / distToTarget) * aSpeed * dt;
      this.albastyX += stepX;
      this.albastyZ += stepZ;
      const targetYaw = Math.atan2(toTX, toTZ);
      let diff = targetYaw - this.albastyYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.albastyYaw += diff * Math.min(1, dt * 4.5);
    } else if (this.ai.state === 'combing' || this.ai.inspectingWardrobe) {
      // Face slightly toward chamber center / wardrobe
      const lookYaw = Math.atan2(dxP, dzP);
      let diff = lookYaw - this.albastyYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.albastyYaw += diff * Math.min(1, dt * 2.2);
    }

    this.albasty.root.position.set(this.albastyX, 0, this.albastyZ);
    this.albasty.root.rotation.y = this.albastyYaw;
    this.albasty.updateAnimation(dt, this.ai.state, this.elapsed);

    // Check catch / encounter damage
    if (!this.hairCollected && this.invulnTimer <= 0 && distToAlbasty < 1.32 && (!isHidden || this.ai.state === 'chase')) {
      this.handlePlayerCaught();
    }

    // Rare eerie whisper subtitles & subtle jumpscare flash
    this.whisperTextCooldown -= dt;
    if (this.whisperTextCooldown <= 0 && distToAlbasty < 14 && !this.subtitle) {
      this.whisperTextCooldown = 12 + Math.random() * 10;
      const key =
        this.ai.state === 'combing'
          ? 'albarstyWhisper1'
          : this.ai.state === 'chase'
            ? 'albarstyWeep'
            : 'albarstyWhisper2';
      this.showSubtitle('albarsty', key, 3.8);
    }

    this.randomScareCooldown -= dt;
    if (
      this.randomScareCooldown <= 0 &&
      distToAlbasty > 8 &&
      distToAlbasty < 16 &&
      this.ai.state !== 'chase'
    ) {
      this.randomScareCooldown = 36 + Math.random() * 20;
      this.jumpscareAlpha = 0.55;
      this.trauma = 0.45;
      this.audio.playScareSting();
    }

    // 4. Interaction check
    this.activeHint = this.findActiveInteractable();

    // 5. Spatial Web Audio update
    this.audio.updateSpatial({
      dt,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      albastyX: this.albastyX,
      albastyZ: this.albastyZ,
      albastyActive: !this.hairCollected,
      albastyState: this.ai.state,
      suspicion: this.ai.suspicion,
      paused: false,
    });

    // Throttled HUD updates (<= 10Hz)
    this.hudThrottleAccum += dt;
    if (this.hudThrottleAccum >= 0.1) {
      this.hudThrottleAccum = 0;
      this.emitHud();
    }
  }

  private handlePlayerCaught(): void {
    this.caughtCount += 1;
    this.lives = Math.max(0, this.lives - 1);
    this.jumpscareAlpha = 1.0;
    this.hurtFlash = 0.95;
    this.trauma = 1.0;
    this.audio.playScareSting();

    if (this.stance === 'hidden') {
      this.stance = 'standing';
      this.holdingBreath = false;
      this.playerX = this.world.wardrobeExitPos.x;
      this.playerZ = this.world.wardrobeExitPos.z;
    }

    if (this.lives <= 0) {
      this.endRun = {
        outcome: 'gameover',
        elapsedSec: this.runElapsedSec,
        bestTimeSec: this.bestTimeSec,
        timesHidden: this.timesHidden,
        batteriesCollected: this.batteriesCollected,
        tabletRead: this.tabletRead,
        caughtCount: this.caughtCount,
        maxSuspicion: Math.round(this.maxSuspicion),
      };
      this.setMode('gameover');
      this.callbacks.onRunFinished(this.endRun);
    } else {
      // Dramatic knockback & brief reprieve
      this.invulnTimer = 3.2;
      this.ai.state = 'search';
      this.ai.suspicion = 55;
      this.ai.stateTimer = 0;
      this.albastyX = Math.max(-8, Math.min(8, this.albastyX - (this.playerX - this.albastyX) * 2.5));
      this.albastyZ = Math.max(-2, Math.min(12, this.albastyZ + 5.5));
      this.showSubtitle('player', 'hurtRecover', 4.2);
      this.emitHud();
    }
  }

  private findActiveInteractable(): InteractableHint | null {
    if (this.stance === 'hidden') {
      return { id: 'hiding_wardrobe', kind: 'wardrobe', distance: 0 };
    }
    this.camera.getWorldDirection(_vec3A);
    let best: WorldInteractable | null = null;
    let bestScore = Infinity;
    let bestDist = Infinity;

    for (const item of this.world.interactables) {
      if (item.collected) continue;
      _vec3B.subVectors(item.position, this.camera.position);
      const dist = _vec3B.length();
      if (dist > item.maxDistance) continue;
      _vec3B.normalize();
      const align = _vec3A.dot(_vec3B);
      if (align < 0.45 && dist > 1.35) continue;
      const score = dist - align * 1.4;
      if (score < bestScore) {
        bestScore = score;
        best = item;
        bestDist = dist;
      }
    }
    return best ? { id: best.id, kind: best.kind, distance: bestDist } : null;
  }

  private checkLineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
    // Simple segment sampling against tower walls
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = ax + (bx - ax) * t;
      const sz = az + (bz - az) * t;
      for (const box of this.world.wallBoxes) {
        if (
          box.id !== 'wardrobe_box' &&
          sx >= box.minX &&
          sx <= box.maxX &&
          sz >= box.minZ &&
          sz <= box.maxZ
        ) {
          return false;
        }
      }
    }
    return true;
  }

  private emitHud(): void {
    const dist = Math.hypot(this.playerX - this.albastyX, this.playerZ - this.albastyZ);
    this.callbacks.onHudUpdate({
      mode: this.mode,
      battery: Math.round(this.battery),
      spareBatteries: this.spareBatteries,
      flashlightOn: this.flashlightOn,
      stamina: Math.round(this.stamina),
      breath: Math.round(this.breath),
      holdingBreath: this.holdingBreath,
      stance: this.stance,
      suspicion: Math.round(this.ai.suspicion),
      albastyState: this.ai.state,
      albastyDistance: Math.round(dist * 10) / 10,
      hairCollected: this.hairCollected,
      tabletRead: this.tabletRead,
      timesHidden: this.timesHidden,
      noiseLevel: Math.round(this.noiseLevel),
      pointerLocked: this.pointerLocked,
      activeHint: this.activeHint,
      subtitle: this.subtitle,
      jumpscareAlpha: this.jumpscareAlpha,
      hurtFlash: this.hurtFlash,
      elapsedSec: this.runElapsedSec,
      isSoftwareGl: this.isSoftwareGl,
      muted: this.audio.isMuted(),
      endRun: this.endRun,
      damageFlashTimer: this.invulnTimer,
      lives: this.lives,
      maxLives: this.maxLives,
      objectiveStep: this.hairCollected ? 'escape_done' : 'find_hair',
      hidingAlert: this.stance === 'hidden' && this.ai.inspectingWardrobe,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindEvents();
    this.audio.dispose();
    this.world.dispose();
    this.albasty.dispose();
    this.textures.dispose();
    this.dustPoints.geometry.dispose();
    (this.dustPoints.material as THREE.Material).dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
