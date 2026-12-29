import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameMode, GraphicsQuality, QUALITY_PRESETS } from './types';
import { DEFAULT_EXPOSURE, EYE_HEIGHT_CROUCH, EYE_HEIGHT_STAND, clampDt } from './rules';
import {
  TASH_CROUCH_SPEED,
  TASH_HEARTH_POS,
  TASH_PIT_POS,
  TASH_RUN_SPEED,
  TASH_SPAWN,
  TASH_WALK_SPEED,
  TASH_WELL_POS,
  TashFloorType,
  getFloorAtWorld,
  getRoomAtWorld,
  getRoomCenterWorld,
  resolveTashRabatMove,
} from './tashRabatMap';
import { createBuranaTextures, BuranaTexturePack } from './textures';
import { buildTashRabatWorld, TashRabatWorld } from './tashRabatWorld';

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
  private hudAccum = 0;
  private footstepAccum = 0;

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

  // Audio (pure procedural Web Audio: surface-aware footsteps + quiet cold steppe wind)
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private muted = false;

  // Input
  private keys = new Set<string>();
  private pointerLocked = false;
  private touchControlsEnabled = false;
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private virtualSprint = false;
  private touchDragActive = false;
  private lastTouchX = 0;
  private lastTouchY = 0;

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
    this.exposure = Math.max(0.5, Math.min(2.0, initialExposure));
    this.isSoftwareGl = detectSoftwareGl();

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
    // Balanced cool night fog: silhouettes clearly readable 2–3m even WITHOUT flashlight, fading past 10–12m
    this.scene.fog = new THREE.Fog(0x070e1b, 2.2, 13.5);

    if (!this.isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environmentIntensity = 0.24;
      pmrem.dispose();
    }

    this.camera = new THREE.PerspectiveCamera(68, width / height, 0.08, 45);
    this.camera.rotation.order = 'YXZ';

    // Cold bluish ambient + hemisphere so walls & floor silhouettes stay visible at 2–3m without flashlight
    this.ambientLight = new THREE.AmbientLight(0x4f71a1, 0.28);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x6388ba, 0x202a38, 0.34);
    this.scene.add(this.hemiLight);

    // Balanced warm-neutral flashlight with clear beam center fading softly into cold dark fog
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

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.bindEvents();
    this.syncCameraAndFlashlight();
    this.emitHud();

    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  private ensureAudio(): void {
    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.72;
      master.connect(ctx.destination);

      // Subtle cold mountain wind drifting through Tash-Rabat corridors
      const bufLen = ctx.sampleRate * 3;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 185;
      filter.Q.value = 1.6;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.08;

      windSrc.connect(filter);
      filter.connect(windGain);
      windGain.connect(master);
      windSrc.start();

      this.audioCtx = ctx;
      this.masterGain = master;
      this.windGain = windGain;
    } catch {
      // ignore Web Audio failures in headless browsers
    }
  }

  private playFootstep(floor: TashFloorType, running: boolean, crouching: boolean): void {
    if (!this.audioCtx || !this.masterGain || this.muted) return;
    const now = this.audioCtx.currentTime;
    const vol = crouching ? 0.06 : running ? 0.24 : 0.14;

    if (floor === 'stone') {
      // Crisp stone slab click
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140 + Math.random() * 35, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.075);
      gain.gain.setValueAtTime(vol * 0.9, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (floor === 'gravel') {
      // Crunchy gravel scrape
      const len = Math.floor(this.audioCtx.sampleRate * 0.11);
      const buf = this.audioCtx.createBuffer(1, len, this.audioCtx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.sin((i / len) * Math.PI);
        d[i] = (Math.random() * 2 - 1) * env;
      }
      const src = this.audioCtx.createBufferSource();
      src.buffer = buf;
      const bp = this.audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450 + Math.random() * 450;
      bp.Q.value = 0.8;
      const gain = this.audioCtx.createGain();
      gain.gain.value = vol * 0.85;
      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
    } else {
      // Dull earthen thud
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(92 + Math.random() * 20, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.095);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.11);
    }
  }

  private playFlashlightClick(): void {
    if (!this.audioCtx || !this.masterGain || this.muted) return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(this.flashlightOn ? 920 : 620, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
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
    if (this.mode !== 'playing') return;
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
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onCanvasMouseDown = (e: MouseEvent) => {
    if (this.mode !== 'playing' || this.touchControlsEnabled) return;
    this.ensureAudio();
    if (!this.pointerLocked && e.button === 0) {
      this.touchDragActive = true;
      this.lastTouchX = e.clientX;
      this.lastTouchY = e.clientY;
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // fallback drag-look stays active
      }
    }
  };

  private onWindowMouseUp = () => {
    this.touchDragActive = false;
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onWindowMouseUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('mousedown', this.onCanvasMouseDown);
  }

  public startNewRun(requestLock = true, spawnRoomParam?: string | null): void {
    this.ensureAudio();
    this.keys.clear();
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.virtualSprint = false;
    this.crouching = false;
    this.blockedByLowDoor = false;
    this.underLowDoor = false;
    this.flashlightOn = true;
    this.visualY = EYE_HEIGHT_STAND;

    // Optional query-param teleport for fast landmark verification (never breaks normal play)
    if (spawnRoomParam === '15') {
      const c = getRoomCenterWorld('hall_15');
      this.playerX = c.x;
      this.playerZ = TASH_HEARTH_POS.z + 3.4;
      this.playerYaw = 0;
      this.playerPitch = 0.14;
    } else if (spawnRoomParam === '25') {
      this.playerX = TASH_WELL_POS.x + 1.5;
      this.playerZ = TASH_WELL_POS.z;
      this.playerYaw = Math.PI / 2;
      this.playerPitch = -0.52;
    } else if (spawnRoomParam === '20') {
      this.playerX = TASH_PIT_POS.x + 1.55;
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
    } else if (spawnRoomParam === '6') {
      const c = getRoomCenterWorld('cell_6');
      this.playerX = c.x;
      this.playerZ = c.z;
      this.playerYaw = Math.PI;
      this.playerPitch = -0.08;
    } else {
      this.playerX = TASH_SPAWN.x;
      this.playerZ = TASH_SPAWN.z;
      this.playerYaw = 0;
      this.playerPitch = -0.05;
    }

    this.mode = 'playing';
    this.callbacks.onModeChange('playing');
    if (requestLock && !this.touchControlsEnabled) {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // ignore pointer lock failures
      }
    }
    this.syncCameraAndFlashlight();
    this.emitHud();
  }

  public setMode(next: GameMode): void {
    this.mode = next;
    this.keys.clear();
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.virtualSprint = false;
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
    if (this.masterGain && this.audioCtx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.audioCtx.currentTime, 0.05);
    }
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

  public applyLookDelta(dx: number, dy: number, sensitivity = 0.0046): void {
    this.playerYaw -= dx * sensitivity;
    this.playerPitch = Math.max(-1.28, Math.min(1.22, this.playerPitch - dy * sensitivity));
  }

  public toggleCrouch(): void {
    if (this.crouching && this.underLowDoor) return; // cannot stand up inside low stone doorway
    this.crouching = !this.crouching;
    this.emitHud();
  }

  public toggleFlashlight(): void {
    this.flashlightOn = !this.flashlightOn;
    this.playFlashlightClick();
    this.emitHud();
  }

  private updateTitleCamera(elapsed: number): void {
    // Atmospheric slow breathing glide inside the main corridor looking north toward Hall 15's warm hearth glow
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
    this.camera.position.set(this.playerX, this.visualY + bob, this.playerZ);
    this.camera.rotation.set(this.playerPitch, this.playerYaw, 0, 'YXZ');

    const forward = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    const right = new THREE.Vector3(1, 0, 0).applyEuler(this.camera.rotation).normalize();
    this.flashlight.position
      .copy(this.camera.position)
      .addScaledVector(right, 0.14)
      .addScaledVector(forward, 0.12);
    this.flashlightTarget.position.copy(this.camera.position).addScaledVector(forward, 8.0);
    this.flashlight.intensity = this.flashlightOn ? 32.0 : 0;
  }

  private stepPlaying(dt: number): void {
    // Keyboard + touch virtual movement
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

    const sprinting =
      !this.crouching && (this.virtualSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    const speed = this.crouching
      ? TASH_CROUCH_SPEED
      : sprinting
        ? TASH_RUN_SPEED
        : TASH_WALK_SPEED;

    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);
    const worldDx = (-sinY * moveForward + cosY * moveRight) * speed * dt;
    const worldDz = (-cosY * moveForward - sinY * moveRight) * speed * dt;

    const res = resolveTashRabatMove(this.playerX, this.playerZ, worldDx, worldDz, this.crouching);
    const actualDist = Math.hypot(res.x - this.playerX, res.z - this.playerZ);
    this.playerX = res.x;
    this.playerZ = res.z;
    this.blockedByLowDoor = res.blockedByLowDoor;
    this.underLowDoor = res.underLowDoor;

    // Smooth eye height transition
    const targetEye = this.crouching ? EYE_HEIGHT_CROUCH : EYE_HEIGHT_STAND;
    this.visualY += (targetEye - this.visualY) * Math.min(1, dt * 11);

    // Head bob & surface-aware footsteps
    if (actualDist > 0.002) {
      const freq = sprinting ? 12.2 : this.crouching ? 6.4 : 8.8;
      this.walkBobPhase += dt * freq;
      this.footstepAccum += actualDist;
      const stride = sprinting ? 1.55 : this.crouching ? 0.92 : 1.25;
      if (this.footstepAccum >= stride) {
        this.footstepAccum = 0;
        this.playFootstep(res.floor, sprinting, this.crouching);
      }
    } else {
      this.walkBobPhase += (0 - this.walkBobPhase) * Math.min(1, dt * 3);
    }

    if (this.windGain && this.audioCtx) {
      const targetWind = res.room?.id === 'hall_15' || res.room?.id === 'well_25' ? 0.13 : 0.065;
      this.windGain.gain.setTargetAtTime(targetWind, this.audioCtx.currentTime, 0.35);
    }

    this.syncCameraAndFlashlight();

    this.hudAccum += dt;
    if (this.hudAccum >= 0.08) {
      this.hudAccum = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const room = getRoomAtWorld(this.playerX, this.playerZ);
    const floor = getFloorAtWorld(this.playerX, this.playerZ);
    this.callbacks.onHudUpdate({
      mode: this.mode,
      roomId: room?.id ?? null,
      roomNumber: room?.number ?? null,
      roomNameRu: room?.nameRu ?? 'Таш-Рабат',
      roomNameKy: room?.nameKy ?? 'Таш-Рабат',
      floor,
      flashlightOn: this.flashlightOn,
      crouching: this.crouching,
      blockedByLowDoor: this.blockedByLowDoor,
      underLowDoor: this.underLowDoor,
      pointerLocked: this.pointerLocked,
      muted: this.muted,
      isSoftwareGl: this.isSoftwareGl,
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
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('mousedown', this.onCanvasMouseDown);

    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }

    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
