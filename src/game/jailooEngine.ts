import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameMode, GraphicsQuality, QUALITY_PRESETS } from './types';
import { DEFAULT_EXPOSURE, EYE_HEIGHT_CROUCH, EYE_HEIGHT_STAND, clampDt } from './rules';
import {
  JAILOO_GOAL_Z,
  JAILOO_QUIET_SPEED,
  JAILOO_RUN_SPEED,
  JAILOO_SPAWN,
  JAILOO_WALK_SPEED,
  getJailooZone,
  jailooTerrainHeight,
  resolveJailooMove,
} from './jailooMap';
import {
  EmberState,
  computeEmberLightParams,
  createEmberState,
  stepEmber,
} from './emberRules';
import { JailooWorld, buildJailooWorld } from './jailooWorld';
import { JailooAudioEngine } from './jailooAudio';
import { safeRequestPointerLock } from './pointerLock';

export interface JailooHudSnapshot {
  mode: GameMode;
  zoneNameRu: string;
  zoneNameKy: string;
  emberPct: number;
  blowing: boolean;
  lookingDown: boolean;
  crouching: boolean;
  sprinting: boolean;
  distanceToYurt: number;
  progressPct: number;
  pointerLocked: boolean;
  muted: boolean;
  elapsedSec: number;
  isSoftwareGl: boolean;
  noticeRu: string | null;
  noticeKy: string | null;
  fadeAlpha: number;
}

export interface JailooCallbacks {
  onHudUpdate: (snap: JailooHudSnapshot) => void;
  onModeChange: (mode: GameMode) => void;
}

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

export class JailooEngine {
  private container: HTMLElement;
  private callbacks: JailooCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private fog: THREE.Fog;
  private envRT: THREE.WebGLRenderTarget;
  private world: JailooWorld;

  private emberLight: THREE.PointLight;
  private bowlGroup: THREE.Group;
  private coalMesh: THREE.Mesh;
  private coalMat: THREE.MeshStandardMaterial;
  private sparkPoints: THREE.Points;
  private sparkGeo: THREE.BufferGeometry;
  private sparkSeeds: Float32Array;

  // Player state
  private mode: GameMode = 'title';
  private playerX = JAILOO_SPAWN.x;
  private playerZ = JAILOO_SPAWN.z;
  private playerYaw = JAILOO_SPAWN.yaw;
  private playerPitch = -0.05;
  private eyeOffsetY = EYE_HEIGHT_STAND;
  private crouching = false;
  private sprinting = false;
  private walkBobPhase = 0;
  private stepAccum = 0;

  // Ember & checkpoint state
  private emberState: EmberState = createEmberState(0.9, JAILOO_SPAWN.z);
  private windGust = 0;
  private fadeAlpha = 0;
  private respawnTimer = 0;
  private noticeRu: string | null = null;
  private noticeKy: string | null = null;
  private noticeTimer = 0;

  // Display / audio / loop
  private exposure = DEFAULT_EXPOSURE;
  private muted = false;
  private elapsed = 0;
  private runElapsedSec = 0;
  private audio = new JailooAudioEngine();

  // Input
  private keys = new Set<string>();
  private virtualInteract = false;
  private pointerLocked = false;
  private lastPointerLockExitMs = 0;
  private touchControlsEnabled = false;
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private virtualSprint = false;
  private touchDragActive = false;
  private lastTouchX = 0;
  private lastTouchY = 0;

  private frameId = 0;
  private lastTime = 0;
  private hudAccum = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    quality: GraphicsQuality,
    muted: boolean,
    exposure: number,
    callbacks: JailooCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.muted = muted;
    this.audio.setMuted(muted);
    this.exposure = exposure;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.86 + this.exposure * 0.44;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.setSize(container.clientWidth || window.innerWidth || 1280, container.clientHeight || window.innerHeight || 720, false);
    container.replaceChildren();
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#060b14');
    // Thick moonlit mountain fog whose visible distance dynamically breathes with the ember glow
    this.fog = new THREE.Fog('#080f1a', 6.0, 48.0);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      68,
      (container.clientWidth || 1280) / (container.clientHeight || 720),
      0.08,
      260
    );

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.08;
    pmrem.dispose();

    // Very dim cool moonlight so silhouettes of mountains, yurts, and balbals stay faintly readable
    this.scene.add(new THREE.AmbientLight('#27354d', 0.14));
    this.scene.add(new THREE.HemisphereLight('#3b5173', '#0e110c', 0.24));

    // Primary gameplay light: the glowing ember held in the clay/brass bowl!
    this.emberLight = new THREE.PointLight('#ff7e29', 9.0, 18.0, 1.55);
    this.scene.add(this.emberLight);

    // Handheld first-person ember bowl view-model (чойрон)
    this.bowlGroup = new THREE.Group();
    const clayMat = new THREE.MeshStandardMaterial({
      color: '#2e221b',
      roughness: 0.78,
      metalness: 0.18,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#6e5230',
      roughness: 0.42,
      metalness: 0.78,
    });
    // Outer bowl body
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.072, 0.085, 16, 1, false),
      clayMat
    );
    cup.position.y = -0.04;
    this.bowlGroup.add(cup);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.014, 7, 18), rimMat);
    rim.rotation.x = Math.PI / 2;
    this.bowlGroup.add(rim);
    // Dark ash bed
    const ash = new THREE.Mesh(
      new THREE.CircleGeometry(0.118, 16),
      new THREE.MeshStandardMaterial({ color: '#1b1815', roughness: 0.98 })
    );
    ash.rotation.x = -Math.PI / 2;
    ash.position.y = -0.008;
    this.bowlGroup.add(ash);
    // Glowing irregular ember coal lump
    this.coalMat = new THREE.MeshStandardMaterial({
      color: '#3b1508',
      emissive: new THREE.Color('#ff5e12'),
      emissiveIntensity: 3.0,
      roughness: 0.85,
    });
    this.coalMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.056, 1), this.coalMat);
    this.coalMesh.scale.set(1.25, 0.72, 1.05);
    this.coalMesh.position.set(0, 0.018, 0);
    this.bowlGroup.add(this.coalMesh);

    // Subtle rising sparks lifted when fanning the ember
    const sparkCount = 16;
    const sparkPos = new Float32Array(sparkCount * 3);
    this.sparkSeeds = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i++) this.sparkSeeds[i] = i / sparkCount;
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    this.sparkPoints = new THREE.Points(
      this.sparkGeo,
      new THREE.PointsMaterial({
        color: '#ffbe66',
        size: 0.018,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.bowlGroup.add(this.sparkPoints);

    this.bowlGroup.position.set(0, -0.31, -0.46);
    this.camera.add(this.bowlGroup);
    this.scene.add(this.camera);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildJailooWorld(maxAniso);
    this.scene.add(this.world.group);

    this.applyQuality(quality);
    this.syncCamera();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.lastTime = performance.now();
    this.loop();
  }

  private showNotice(ru: string, ky: string, duration = 2.8): void {
    this.noticeRu = ru;
    this.noticeKy = ky;
    this.noticeTimer = duration;
  }

  public applyQuality(quality: GraphicsQuality): void {
    const preset = QUALITY_PRESETS[quality];
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap)
    );
  }

  public setExposure(val: number): void {
    this.exposure = val;
    this.renderer.toneMappingExposure = 0.86 + val * 0.44;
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
    this.virtualMoveX = strafe;
    this.virtualMoveZ = forward;
  }

  public setVirtualSprint(sprinting: boolean): void {
    this.virtualSprint = sprinting;
  }

  public setVirtualInteract(held: boolean): void {
    this.virtualInteract = held;
  }

  public toggleCrouch(): void {
    if (this.mode !== 'playing') return;
    this.crouching = !this.crouching;
    this.emitHud();
  }

  public applyLookDelta(dx: number, dy: number): void {
    if (this.mode !== 'playing') return;
    this.playerYaw -= dx * 0.0026;
    this.playerPitch = Math.max(-1.22, Math.min(1.05, this.playerPitch - dy * 0.0024));
  }

  private resetToCheckpoint(keepTimer: boolean): void {
    this.playerX = JAILOO_SPAWN.x;
    this.playerZ = this.emberState.checkpointZ;
    this.playerYaw = 0;
    this.playerPitch = -0.05;
    this.eyeOffsetY = EYE_HEIGHT_STAND;
    this.crouching = false;
    this.sprinting = false;
    this.emberState = createEmberState(0.88, this.emberState.checkpointZ);
    this.respawnTimer = 0;
    if (!keepTimer) {
      this.runElapsedSec = 0;
      this.noticeRu = null;
      this.noticeKy = null;
      this.noticeTimer = 0;
    }
  }

  public startNewRun(requestLock = true): void {
    this.audio.unlock();
    this.emberState = createEmberState(0.9, JAILOO_SPAWN.z);
    this.resetToCheckpoint(false);
    this.fadeAlpha = 0.65;
    this.keys.clear();
    this.virtualInteract = false;
    this.mode = 'playing';
    this.callbacks.onModeChange('playing');
    this.syncCamera();
    this.emitHud();

    if (requestLock && !this.touchControlsEnabled) {
      safeRequestPointerLock(this.renderer.domElement, this.lastPointerLockExitMs);
    }
  }

  public setMode(nextMode: GameMode): void {
    this.mode = nextMode;
    this.callbacks.onModeChange(nextMode);
    if (nextMode !== 'playing') {
      this.keys.clear();
      this.virtualInteract = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } else if (!this.touchControlsEnabled) {
      safeRequestPointerLock(this.renderer.domElement, this.lastPointerLockExitMs);
    }
    this.emitHud();
  }

  private syncCamera(): void {
    const groundY = jailooTerrainHeight(this.playerX, this.playerZ);
    const bob = Math.sin(this.walkBobPhase) * (this.crouching ? 0.018 : 0.036);
    this.camera.position.set(this.playerX, groundY + this.eyeOffsetY + bob, this.playerZ);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.playerPitch, this.playerYaw, 0);

    // Ember bowl view-model lifts closer to player's face while blowing on it!
    const lift = this.emberState.blowing ? 0.11 : this.emberState.lookingDown ? 0.055 : 0;
    const blowPulse = this.emberState.blowing ? Math.sin(this.elapsed * 10) * 0.008 : 0;
    this.bowlGroup.visible = this.mode === 'playing';
    this.bowlGroup.position.set(
      0,
      -0.31 + lift + bob * 0.45 + blowPulse,
      -0.46 + (this.emberState.blowing ? 0.09 : 0)
    );
    this.bowlGroup.rotation.x = this.emberState.blowing ? 0.22 : 0.08;

    // Scale PointLight, fog sight distance, and coal emissive color straight from ember warmth
    const params = computeEmberLightParams(this.emberState.ember);
    const flicker =
      (Math.sin(this.elapsed * 9.8) * 0.08 + Math.cos(this.elapsed * 15.4) * 0.06) *
      (this.emberState.blowing ? 2.4 : 1.0);

    this.coalMesh.scale.set(
      1.25 * params.coalScale,
      0.72 * params.coalScale,
      1.05 * params.coalScale
    );
    this.coalMat.emissive.setRGB(params.r, params.g, params.b);
    this.coalMat.emissiveIntensity = 0.2 + Math.pow(this.emberState.ember, 1.05) * (this.emberState.blowing ? 5.5 : 3.4);

    // Update rising sparks above the coal
    const sAttr = this.sparkGeo.getAttribute('position') as THREE.BufferAttribute;
    const sparkSpeed = this.emberState.blowing ? 1.8 : 0.55;
    for (let i = 0; i < this.sparkSeeds.length; i++) {
      const life = (this.sparkSeeds[i] + this.elapsed * sparkSpeed) % 1;
      const spread = (this.emberState.blowing ? 0.1 : 0.05) * (0.4 + life);
      const ang = this.sparkSeeds[i] * Math.PI * 14 + this.elapsed * 1.5;
      sAttr.setXYZ(
        i,
        Math.cos(ang) * spread * life,
        0.025 + life * (this.emberState.blowing ? 0.34 : 0.18),
        Math.sin(ang) * spread * life
      );
    }
    sAttr.needsUpdate = true;
    this.sparkPoints.visible = this.emberState.ember > 0.08;

    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    this.emberLight.position.set(
      this.playerX + fwdX * 0.42,
      groundY + this.eyeOffsetY - 0.18 + bob,
      this.playerZ + fwdZ * 0.42
    );
    this.emberLight.color.setRGB(params.r, params.g, params.b);
    this.emberLight.intensity = Math.max(0.25, params.intensity * (1 + flicker));
    this.emberLight.distance = params.distance;

    this.fog.near = params.fogNear;
    this.fog.far = params.fogFar;
  }

  private stepTitleCamera(dt: number): void {
    this.elapsed += dt;
    const sway = Math.sin(this.elapsed * 0.18) * 3.5;
    const z = -6 + Math.cos(this.elapsed * 0.12) * 2.5;
    const gy = jailooTerrainHeight(sway, z);
    this.camera.position.set(sway, gy + 2.6, z);
    this.camera.lookAt(0, jailooTerrainHeight(0, -40) + 1.8, -42);
    this.bowlGroup.visible = false;
    this.emberLight.position.set(0, gy + 1.5, -2.5);
    this.emberLight.intensity = 6.5;
    this.fog.near = 6;
    this.fog.far = 52;
    this.world.updateAtmosphere(this.elapsed, 0.85);
  }

  private stepPlaying(dt: number): void {
    this.elapsed += dt;
    this.runElapsedSec += dt;
    this.fadeAlpha = Math.max(0, this.fadeAlpha - dt * 1.15);

    if (this.noticeTimer > 0) {
      this.noticeTimer -= dt;
      if (this.noticeTimer <= 0) {
        this.noticeRu = null;
        this.noticeKy = null;
      }
    }

    // Handle ember-death checkpoint respawn smoothly
    if (this.respawnTimer > 0) {
      this.respawnTimer -= dt;
      this.fadeAlpha = Math.min(1, this.fadeAlpha + dt * 2.6);
      if (this.respawnTimer <= 0) {
        this.resetToCheckpoint(true);
        this.showNotice(
          'Уголь погас — вы вернулись к стойбищу',
          'Чок өчүп калды — стойбищага кайттыңыз',
          3.2
        );
      }
      this.syncCamera();
      this.emitHud();
      return;
    }

    // Movement input
    let moveRight = this.virtualMoveX;
    let moveForward = this.virtualMoveZ;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;

    const moving = Math.hypot(moveRight, moveForward) > 0.01;
    this.sprinting =
      moving &&
      !this.crouching &&
      !this.emberState.blowing &&
      (this.virtualSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));

    if (moving) {
      const len = Math.max(1, Math.hypot(moveRight, moveForward));
      moveRight /= len;
      moveForward /= len;
      const speed = this.crouching
        ? JAILOO_QUIET_SPEED
        : this.sprinting
          ? JAILOO_RUN_SPEED
          : this.emberState.blowing
            ? JAILOO_QUIET_SPEED * 1.1
            : JAILOO_WALK_SPEED;
      const sinY = Math.sin(this.playerYaw);
      const cosY = Math.cos(this.playerYaw);
      const dx = (-sinY * moveForward + cosY * moveRight) * speed * dt;
      const dz = (-cosY * moveForward - sinY * moveRight) * speed * dt;
      const res = resolveJailooMove(this.playerX, this.playerZ, dx, dz);
      const moved = Math.hypot(res.x - this.playerX, res.z - this.playerZ);
      this.playerX = res.x;
      this.playerZ = res.z;

      this.walkBobPhase += dt * (this.sprinting ? 11.4 : this.crouching ? 5.8 : 8.0);
      this.stepAccum += moved;
      if (this.stepAccum >= (this.sprinting ? 1.65 : 2.15)) {
        this.stepAccum = 0;
        this.audio.playGrassStep(this.crouching, this.sprinting);
      }
    } else {
      this.walkBobPhase = THREE.MathUtils.damp(this.walkBobPhase, 0, 9, dt);
    }

    const targetEye = this.crouching ? EYE_HEIGHT_CROUCH : EYE_HEIGHT_STAND;
    this.eyeOffsetY += (targetEye - this.eyeOffsetY) * Math.min(1, dt * 8.0);

    // Step ember cooling & look-down-and-hold-E blowing
    const holdingE = this.virtualInteract || this.keys.has('KeyE');
    stepEmber(this.emberState, {
      dt,
      pitch: this.playerPitch,
      holdingInteract: holdingE,
      sprinting: this.sprinting,
      crouching: this.crouching,
      windGust: this.windGust,
    });

    // Stereo pan from player toward grandma's yurt for guiding dog barks
    const gx = 0 - this.playerX;
    const gz = JAILOO_GOAL_Z - this.playerZ;
    const gd = Math.hypot(gx, gz) || 1;
    const rx = Math.cos(this.playerYaw);
    const rz = -Math.sin(this.playerYaw);
    const goalPan = (gx * rx + gz * rz) / gd;
    this.windGust = this.audio.updateAmbient(
      dt,
      true,
      this.emberState.ember,
      this.emberState.blowing,
      this.sprinting,
      goalPan
    );

    if (this.emberState.extinguished) {
      this.audio.playEmberOut();
      this.respawnTimer = 0.85;
    }

    // Reached grandmother's yurt threshold (Part 1 endpoint preview!)
    if (Math.hypot(this.playerX, this.playerZ - JAILOO_GOAL_Z) < 4.6) {
      this.setMode('victory');
      return;
    }

    this.world.updateAtmosphere(this.elapsed, this.emberState.ember);
    this.syncCamera();

    this.hudAccum += dt;
    if (this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const zone = getJailooZone(this.playerZ);
    const dist = Math.max(0, Math.round(Math.hypot(this.playerX, this.playerZ - JAILOO_GOAL_Z) - 3.6));
    const progress = Math.max(
      0,
      Math.min(100, Math.round(((JAILOO_SPAWN.z - this.playerZ) / (JAILOO_SPAWN.z - JAILOO_GOAL_Z)) * 100))
    );
    this.callbacks.onHudUpdate({
      mode: this.mode,
      zoneNameRu: zone.nameRu,
      zoneNameKy: zone.nameKy,
      emberPct: Math.round(this.emberState.ember * 100),
      blowing: this.emberState.blowing,
      lookingDown: this.emberState.lookingDown,
      crouching: this.crouching,
      sprinting: this.sprinting,
      distanceToYurt: dist,
      progressPct: progress,
      pointerLocked: this.pointerLocked,
      muted: this.muted,
      elapsedSec: this.runElapsedSec,
      isSoftwareGl: this.isSoftwareGl,
      noticeRu: this.noticeRu,
      noticeKy: this.noticeKy,
      fadeAlpha: this.fadeAlpha,
    });
  }

  private loop = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = clampDt((now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.mode === 'title') {
      this.stepTitleCamera(dt);
    } else if (this.mode === 'playing') {
      this.stepPlaying(dt);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.loop, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private onResize = (): void => {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1280);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight || 720);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.mode !== 'playing') return;
    if (e.code === 'Escape') {
      this.setMode('paused');
      return;
    }
    this.keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') {
      this.toggleCrouch();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    if (this.pointerLocked || this.touchDragActive) {
      this.applyLookDelta(e.movementX, e.movementY);
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.mode !== 'playing' || e.pointerType === 'touch') return;
    this.audio.unlock();
    if (!this.pointerLocked) {
      safeRequestPointerLock(this.renderer.domElement, this.lastPointerLockExitMs);
    }
  };

  private onTouchStart = (e: TouchEvent): void => {
    if (this.mode !== 'playing' || this.touchControlsEnabled || e.touches.length === 0) return;
    this.audio.unlock();
    this.touchDragActive = true;
    this.lastTouchX = e.touches[0].clientX;
    this.lastTouchY = e.touches[0].clientY;
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (!this.touchDragActive || e.touches.length === 0) return;
    const tx = e.touches[0].clientX;
    const ty = e.touches[0].clientY;
    this.applyLookDelta(tx - this.lastTouchX, ty - this.lastTouchY);
    this.lastTouchX = tx;
    this.lastTouchY = ty;
  };

  private onTouchEnd = (): void => {
    this.touchDragActive = false;
  };

  private onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (this.pointerLocked && !locked) {
      this.lastPointerLockExitMs = performance.now();
    }
    this.pointerLocked = locked;
    this.emitHud();
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('touchstart', this.onTouchStart, { passive: true });
    dom.addEventListener('touchmove', this.onTouchMove, { passive: true });
    dom.addEventListener('touchend', this.onTouchEnd);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('touchstart', this.onTouchStart);
    dom.removeEventListener('touchmove', this.onTouchMove);
    dom.removeEventListener('touchend', this.onTouchEnd);
    this.world.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    this.audio.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
