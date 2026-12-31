import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameMode, GraphicsQuality, QUALITY_PRESETS } from './types';
import { DEFAULT_EXPOSURE, EYE_HEIGHT_CROUCH, EYE_HEIGHT_STAND, clampDt } from './rules';
import {
  UNIFIED_CROUCH_SPEED,
  UNIFIED_CRYSTAL,
  UNIFIED_PILLARS,
  UNIFIED_RUN_SPEED,
  UNIFIED_SPAWN,
  UNIFIED_SUN_SOURCE,
  UNIFIED_WALK_SPEED,
  UNIFIED_WALLS,
  createUnifiedMirrors,
  getUnifiedOverviewCamera,
  getUnifiedRoomAt,
  gridToWorld,
  isWalkableTile,
  resolveUnifiedMove,
  worldToGrid,
} from './sulaimanUnifiedMap';
import {
  MirrorConfig,
  traceCaveSunbeam,
} from './sunBeamOptics';
import {
  ThrownRockVisual,
  UnifiedCaveWorld,
  buildUnifiedCaveWorld,
} from './sulaimanUnifiedWorld';
import {
  DooBehaviorState,
  DooState,
  createDooState,
  notifyDooNoise,
  stepDooAI,
} from './dooAI';
import {
  ScareDirectorState,
  createScareDirector,
  stepScareDirector,
} from './sulaimanScares';
import { SulaimanAudioEngine } from './sulaimanAudio';
import { safeRequestPointerLock } from './pointerLock';

export interface SunBeamHudSnapshot {
  mode: GameMode;
  hallIndex: number;
  totalHalls: number;
  hallNameRu: string;
  hallNameKy: string;
  mirrorsLit: number;
  totalMirrors: number;
  sealHit: boolean;
  sealCharge: number; // 0..1 crystal / petrify charge
  gateOpen: boolean; // crystal downward beam active
  transitionAlpha: number;
  turningMirrorLabelRu: string | null;
  turningMirrorLabelKy: string | null;
  nearMirrorLabelRu: string | null;
  nearMirrorLabelKy: string | null;
  turnNoiseLevel: number;
  sunDriftDeg: number;
  /** 0 = eclipsed by passing cloud, 1 = full blazing sun */
  sunStrength: number;
  cloudActive: boolean;
  candleOn: boolean;
  crouching: boolean;
  pointerLocked: boolean;
  muted: boolean;
  elapsedSec: number;
  isSoftwareGl: boolean;
  rocksLeft: number;
  dooState: DooBehaviorState;
  dooDist: number;
  dooInPit: boolean;
  dooPetrifyPct: number;
  dooPetrified: boolean;
  noticeRu: string | null;
  noticeKy: string | null;
  jumpscareAlpha: number;
}

export interface SunBeamCallbacks {
  onHudUpdate: (snap: SunBeamHudSnapshot) => void;
  onModeChange: (mode: GameMode) => void;
}

interface ThrownRockPhysics extends ThrownRockVisual {
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  noiseFired: boolean;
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

/**
 * Passing cloud cycle over the sky-crack fissure:
 * ~22s clear bright sun -> ~2.6s smooth fade out -> ~6.5s total cloud darkness -> ~2.6s smooth return.
 */
function computeCloudSunStrength(elapsedSec: number): number {
  const cycle = 33.7;
  const t = elapsedSec % cycle;
  if (t < 22.0) return 1.0;
  if (t < 24.6) {
    const f = (t - 22.0) / 2.6;
    return 1.0 - f * f * (3 - 2 * f);
  }
  if (t < 31.1) return 0.0;
  const f = (t - 31.1) / 2.6;
  return f * f * (3 - 2 * f);
}

export class SunBeamEngine {
  private container: HTMLElement;
  private callbacks: SunBeamCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;
  private world: UnifiedCaveWorld;

  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private candleLight: THREE.PointLight;
  private handheldCandle: THREE.Group;
  private handheldFlame: THREE.Mesh;

  // Game state
  private mode: GameMode = 'title';
  private mirrors: MirrorConfig[] = createUnifiedMirrors();
  private mirrorTargetYaw = new Map<string, number>();
  private turningMirrorId: string | null = null;
  private lastOverviewMirrorId = 'm1';
  private nearMirrorId: string | null = null;
  private cameraBlend = 0;
  private turnNoiseLevel = 0;
  private crystalHit = false;
  private crystalCharge = 0;
  private petrified = false;
  private petrifyVictoryDelay = 0;
  private mirrorsLit = 0;
  private sunStrength = 1.0;
  private sunDriftRad = 0;
  private runElapsedSec = 0;
  private elapsed = 0;

  // Part 3: Döö giant & distraction rocks
  private doo: DooState = createDooState();
  private dooInPit = false;
  private dooDist = 20;
  private rocks: ThrownRockPhysics[] = [];
  private rocksLeft = 6;
  private rockRefillTimer = 0;
  private playerStepAccum = 0;
  private creakNoiseAccum = 0;
  private noticeRu: string | null = null;
  private noticeKy: string | null = null;
  private noticeTimer = 0;
  private jumpscareAlpha = 0;

  // Part 4: Rare scares & sound-masking state
  private scareDir: ScareDirectorState = createScareDirector();
  private rocksThrown = 0;
  private stillTimer = 0;
  private lastBeamHit: { x: number; y: number; z: number; nx: number; nz: number } | null = null;
  private ambientMaskLevel = 0;
  private scareShake = 0;
  private candleGutterTimer = 0;
  private heartbeatTimer = 0;
  private catchLungeTimer = 0;

  // Reusable camera scratch math (zero GC in loop)
  private readonly _fpPos = new THREE.Vector3();
  private readonly _fpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly _fpQuat = new THREE.Quaternion();
  private readonly _tpPos = new THREE.Vector3();
  private readonly _tpLook = new THREE.Vector3();
  private readonly _tpMat = new THREE.Matrix4();
  private readonly _tpQuat = new THREE.Quaternion();
  private readonly _upVec = new THREE.Vector3(0, 1, 0);

  // Player state
  private playerX = UNIFIED_SPAWN.x;
  private playerZ = UNIFIED_SPAWN.z;
  private playerYaw = UNIFIED_SPAWN.yaw;
  private playerPitch = -0.05;
  private visualY = EYE_HEIGHT_STAND;
  private crouching = false;
  private candleOn = true;
  private exposure = DEFAULT_EXPOSURE;
  private walkBobPhase = 0;
  private muted = false;

  // Input
  private keys = new Set<string>();
  private pointerLocked = false;
  private lastPointerLockExitMs = 0;
  private touchControlsEnabled = false;
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private virtualSprint = false;
  private touchDragActive = false;
  private lastTouchX = 0;
  private lastTouchY = 0;

  // Part 4: Full spatial Web Audio engine (drips, wind gusts, stereo-panned Döö & scares)
  private audio = new SulaimanAudioEngine();

  // Loop
  private frameId = 0;
  private lastTime = 0;
  private hudAccum = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    quality: GraphicsQuality,
    muted: boolean,
    exposure: number,
    callbacks: SunBeamCallbacks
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
    this.renderer.toneMappingExposure = 0.78 + this.exposure * 0.42;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.setSize(container.clientWidth || window.innerWidth || 1280, container.clientHeight || window.innerHeight || 720, false);
    container.replaceChildren();
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#010204');
    // Deep pitch-black cavern horror fog: unlit walls vanish into darkness so candle & sunbeam rule the scene
    this.scene.fog = new THREE.Fog('#010204', 2.8, 20.5);

    this.camera = new THREE.PerspectiveCamera(
      68,
      (container.clientWidth || 1280) / (container.clientHeight || 720),
      0.08,
      85
    );

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    // Very faint IBL so bronze mirrors glint subtly without brightening cave stone
    this.scene.environmentIntensity = 0.05;
    pmrem.dispose();

    // True pitch-dark cave base — player relies on the candle & sunlight!
    this.ambientLight = new THREE.AmbientLight('#1b2230', 0.03);
    this.scene.add(this.ambientLight);
    this.hemiLight = new THREE.HemisphereLight('#212b3d', '#080604', 0.05);
    this.scene.add(this.hemiLight);

    // Rich warm tallow candle carried in hand ([F]) — unmistakable golden pool on nearby textured rock!
    this.candleLight = new THREE.PointLight('#ff8f32', 12.5, 11.8, 1.62);
    this.scene.add(this.candleLight);

    // Handheld first-person tallow candle view-model (hidden during 3rd-person mirror overview!)
    this.handheldCandle = new THREE.Group();
    const wax = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.026, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: '#d9c8a2', roughness: 0.85 })
    );
    wax.position.y = -0.08;
    this.handheldCandle.add(wax);
    const holder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.038, 0.018, 10),
      new THREE.MeshStandardMaterial({ color: '#5c4124', roughness: 0.45, metalness: 0.82 })
    );
    holder.position.y = -0.16;
    this.handheldCandle.add(holder);
    this.handheldFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.018, 0.068, 7),
      new THREE.MeshBasicMaterial({ color: '#ffdf88' })
    );
    this.handheldFlame.position.y = 0.035;
    this.handheldCandle.add(this.handheldFlame);
    this.handheldCandle.position.set(0.28, -0.24, -0.44);
    this.camera.add(this.handheldCandle);
    this.scene.add(this.camera);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    for (const m of this.mirrors) this.mirrorTargetYaw.set(m.id, m.yaw);
    this.world = buildUnifiedCaveWorld(this.mirrors, maxAniso);
    this.scene.add(this.world.group);

    this.applyQuality(quality);
    this.refreshOptics();
    this.syncCamera();

    if (!this.isSoftwareGl) {
      this.world.warmTextures(this.renderer);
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

  private ensureAudio(): void {
    this.audio.unlock();
  }

  public applyQuality(quality: GraphicsQuality): void {
    const preset = QUALITY_PRESETS[quality];
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap)
    );
  }

  public setExposure(val: number): void {
    this.exposure = val;
    this.renderer.toneMappingExposure = 0.78 + val * 0.42;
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

  public toggleCrouch(): void {
    if (this.mode !== 'playing' || this.turningMirrorId) return;
    this.crouching = !this.crouching;
    this.emitHud();
  }

  public toggleFlashlight(): void {
    if (this.mode !== 'playing') return;
    this.ensureAudio();
    this.candleOn = !this.candleOn;
    this.audio.playCandleToggle(this.candleOn);
    this.emitHud();
  }

  public throwRock(): void {
    if (this.mode !== 'playing' || this.turningMirrorId) return;
    this.ensureAudio();
    if (this.rocksLeft <= 0) {
      this.showNotice('Нет камней — найди брошенные на полу', 'Таш жок — жерден ал', 1.8);
      return;
    }
    this.rocksLeft -= 1;
    this.rocksThrown += 1;
    const speed = 10.5;
    const sinY = Math.sin(this.playerYaw);
    const cosY = Math.cos(this.playerYaw);
    const cosP = Math.cos(this.playerPitch);
    const vy = Math.sin(this.playerPitch) * speed + 2.8;
    const vx = -sinY * cosP * speed;
    const vz = -cosY * cosP * speed;
    this.rocks.push({
      x: this.playerX - sinY * 0.45,
      y: this.visualY - 0.12,
      z: this.playerZ - cosY * 0.45,
      vx,
      vy,
      vz,
      active: true,
      grounded: false,
      noiseFired: false,
    });
    if (this.rocks.length > 10) this.rocks.shift();
    this.emitHud();
  }

  public toggleInteract(): void {
    if (this.mode !== 'playing') return;
    this.ensureAudio();
    if (this.turningMirrorId) {
      this.turningMirrorId = null;
      this.turnNoiseLevel = 0;
      this.emitHud();
      return;
    }
    if (this.nearMirrorId) {
      const m = this.mirrors.find((mr) => mr.id === this.nearMirrorId);
      if (m) {
        this.mirrorTargetYaw.set(m.id, m.yaw);
        this.turningMirrorId = m.id;
        this.lastOverviewMirrorId = m.id;
        this.emitHud();
      }
    }
  }

  public applyLookDelta(dx: number, dy: number): void {
    if (this.mode !== 'playing') return;
    if (this.turningMirrorId) {
      const m = this.mirrors.find((mr) => mr.id === this.turningMirrorId);
      if (m) {
        // Heavy slow manual bronze rotation — zero auto-aim!
        const curTarget = this.mirrorTargetYaw.get(m.id) ?? m.yaw;
        const deltaYaw = -dx * 0.00125;
        const nextTarget = Math.max(m.minYaw, Math.min(m.maxYaw, curTarget + deltaYaw));
        this.mirrorTargetYaw.set(m.id, nextTarget);
      }
      return;
    }
    this.playerYaw -= dx * 0.0026;
    this.playerPitch = Math.max(-1.25, Math.min(1.1, this.playerPitch - dy * 0.0024));
  }

  public startNewRun(requestLock = true): void {
    this.ensureAudio();
    this.mirrors = createUnifiedMirrors();
    this.mirrorTargetYaw.clear();
    for (const m of this.mirrors) this.mirrorTargetYaw.set(m.id, m.yaw);

    this.turningMirrorId = null;
    this.lastOverviewMirrorId = 'm1';
    this.nearMirrorId = null;
    this.cameraBlend = 0;
    this.turnNoiseLevel = 0;
    this.crystalHit = false;
    this.crystalCharge = 0;
    this.petrified = false;
    this.petrifyVictoryDelay = 0;
    this.sunStrength = 1.0;
    this.runElapsedSec = 0;

    // Reset Döö & rocks
    this.doo = createDooState();
    this.dooInPit = true;
    this.dooDist = 20;
    this.rocks = [];
    this.rocksLeft = 6;
    this.rockRefillTimer = 0;
    this.playerStepAccum = 0;
    this.creakNoiseAccum = 0;
    this.noticeRu = null;
    this.noticeKy = null;
    this.noticeTimer = 0;
    this.jumpscareAlpha = 0;
    this.scareDir = createScareDirector();
    this.rocksThrown = 0;
    this.stillTimer = 0;
    this.lastBeamHit = null;
    this.ambientMaskLevel = 0;
    this.scareShake = 0;
    this.candleGutterTimer = 0;
    this.heartbeatTimer = 0;
    this.catchLungeTimer = 0;

    // Optional debug spawn param (?spawn=pit|shrine|m1..m5)
    const spawnParam = new URLSearchParams(window.location.search).get('spawn');
    if (spawnParam === 'pit') {
      const p = gridToWorld(12, 16);
      this.playerX = p.x;
      this.playerZ = p.z;
      this.playerYaw = 0;
    } else if (spawnParam === 'shrine') {
      const p = gridToWorld(3, 3);
      this.playerX = p.x;
      this.playerZ = p.z;
      this.playerYaw = -Math.PI * 0.5;
    } else if (spawnParam && /^m[1-5]$/.test(spawnParam)) {
      const m = this.mirrors.find((mr) => mr.id === spawnParam);
      if (m) {
        this.playerX = m.x;
        this.playerZ = m.z + 1.2;
        this.playerYaw = 0;
      }
    } else {
      this.playerX = UNIFIED_SPAWN.x;
      this.playerZ = UNIFIED_SPAWN.z;
      this.playerYaw = UNIFIED_SPAWN.yaw;
    }
    this.playerPitch = -0.05;
    this.visualY = EYE_HEIGHT_STAND;
    this.crouching = false;
    this.candleOn = true;
    this.keys.clear();

    this.mode = 'playing';
    this.callbacks.onModeChange('playing');
    this.refreshOptics();
    this.world.syncDoo(this.doo, this.elapsed);
    this.world.syncRocks(this.rocks);
    this.world.syncScares(this.scareDir.active, this.scareDir.pilePos);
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
      this.turningMirrorId = null;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } else if (!this.touchControlsEnabled) {
      safeRequestPointerLock(this.renderer.domElement, this.lastPointerLockExitMs);
    }
    this.emitHud();
  }

  private refreshOptics(): void {
    this.sunDriftRad = 0;
    const trace = traceCaveSunbeam({
      sourceX: UNIFIED_SUN_SOURCE.x,
      sourceY: UNIFIED_SUN_SOURCE.y,
      sourceZ: UNIFIED_SUN_SOURCE.z,
      entryTargetX: this.mirrors[0].x,
      entryTargetY: this.mirrors[0].y,
      entryTargetZ: this.mirrors[0].z,
      mirrors: this.mirrors,
      crystal: UNIFIED_CRYSTAL,
      walls: UNIFIED_WALLS,
      pillars: UNIFIED_PILLARS,
      sunDriftRad: this.sunDriftRad,
      maxBounces: 10,
      maxDist: 48,
    });
    this.mirrorsLit = this.sunStrength > 0.15 ? trace.hitMirrorIds.length : 0;
    this.crystalHit = trace.crystalHit && this.sunStrength > 0.25;
    // Save last wall hit surface for the rare beam-lit giant face scare
    const wallHit = [...trace.segments].reverse().find((s) => s.hitKind === 'wall');
    this.lastBeamHit = wallHit
      ? { x: wallHit.toX, y: wallHit.toY, z: wallHit.toZ, nx: wallHit.normalX, nz: wallHit.normalZ }
      : null;
    this.world.syncMirrors(this.mirrors, this.turningMirrorId ?? this.nearMirrorId);
    this.world.syncBeams(trace.segments, this.elapsed, this.crystalHit, this.sunStrength);
  }

  private syncCamera(): void {
    // Cinematic violent close-up catch lunge jumpscare anchored cleanly in front of Döö's ACTUAL skull
    if (this.catchLungeTimer > 0) {
      const p = 1 - this.catchLungeTimer / 0.68;
      const shakeAmt = 0.06 + p * 0.06;
      const sx = (Math.random() - 0.5) * shakeAmt;
      const sy = (Math.random() - 0.5) * shakeAmt;
      const sz = (Math.random() - 0.5) * shakeAmt;

      this.world.getDooFaceWorldPos(this._tpLook);
      // Stand camera straight in front of Döö's actual world skull; fall back to player tile if a wall is behind
      const faceDist = 1.92 - p * 0.34;
      const sinD = Math.sin(this.doo.yaw);
      const cosD = Math.cos(this.doo.yaw);
      let camX = this._tpLook.x + sinD * faceDist;
      let camZ = this._tpLook.z + cosD * faceDist;
      const g = worldToGrid(camX, camZ);
      if (!isWalkableTile(g.col, g.row)) {
        camX = this.playerX;
        camZ = this.playerZ;
      }
      const camY = this._tpLook.y - 0.24 + p * 0.12;

      this.camera.position.set(camX + sx, camY + sy, camZ + sz);
      this.camera.lookAt(this._tpLook.x, this._tpLook.y - 0.04 + sy * 0.4, this._tpLook.z);

      this.handheldCandle.visible = false;
      // Place warm/harsh close rim light just between lens and Döö's carved skull so fangs & claws pop out of pitch black
      this.candleLight.position.set(
        camX - sinD * 0.45,
        this._tpLook.y - 0.26,
        camZ - cosD * 0.45
      );
      this.candleLight.intensity = 4.6 + Math.sin(this.elapsed * 42) * 1.4;
      return;
    }

    const bob = Math.sin(this.walkBobPhase) * (this.crouching ? 0.018 : 0.032);
    // Subtle proximity tremor + scare micro-jolt
    const proxTremor =
      !this.petrified && this.dooDist < 9.5 ? Math.max(0, (9.5 - this.dooDist) / 9.5) * 0.018 : 0;
    const shake = this.scareShake * 0.07 + proxTremor;
    const jx = shake > 0.001 ? Math.sin(this.elapsed * 47.3) * shake : 0;
    const jy = shake > 0.001 ? Math.cos(this.elapsed * 53.7) * shake : 0;
    const rollJolt = this.scareShake * Math.sin(this.elapsed * 39) * 0.045;

    this._fpPos.set(this.playerX + jx, this.visualY + bob + jy, this.playerZ);
    this._fpEuler.set(this.playerPitch + jy * 0.35, this.playerYaw + jx * 0.35, rollJolt, 'YXZ');
    this._fpQuat.setFromEuler(this._fpEuler);

    if (this.cameraBlend > 0.002) {
      const ov = getUnifiedOverviewCamera(this.turningMirrorId ?? this.lastOverviewMirrorId);
      this._tpPos.set(ov.pos.x, ov.pos.y, ov.pos.z);
      this._tpLook.set(ov.look.x, ov.look.y, ov.look.z);
      this._tpMat.lookAt(this._tpPos, this._tpLook, this._upVec);
      this._tpQuat.setFromRotationMatrix(this._tpMat);

      this.camera.position.lerpVectors(this._fpPos, this._tpPos, this.cameraBlend);
      this.camera.quaternion.slerpQuaternions(this._fpQuat, this._tpQuat, this.cameraBlend);
    } else {
      this.camera.position.copy(this._fpPos);
      this.camera.quaternion.copy(this._fpQuat);
    }

    // Handheld candle flame gutters sharply when an icy draft/scare hits
    const gutterMult =
      this.candleGutterTimer > 0
        ? 0.14 + Math.abs(Math.sin(this.elapsed * 34)) * 0.28
        : 1.0;

    // Handheld candle flames bob smoothly & hide cleanly in mirror overview mode
    this.handheldCandle.visible = this.mode === 'playing' && this.cameraBlend < 0.25;
    this.handheldFlame.visible = this.candleOn;
    const flicker = Math.sin(this.elapsed * 9.5) * 0.55 + Math.cos(this.elapsed * 15.2) * 0.35;
    this.handheldCandle.position.set(
      0.28 + jx * 0.4,
      -0.24 + bob * 0.45 + jy * 0.4,
      -0.44
    );
    this.handheldFlame.scale.set(
      (1 + Math.sin(this.elapsed * 13.0) * 0.1) * Math.max(0.35, gutterMult),
      (0.92 + Math.cos(this.elapsed * 11.4) * 0.18) * Math.max(0.25, gutterMult),
      1
    );

    this.candleLight.position.set(
      this.playerX - Math.sin(this.playerYaw) * 0.42 + Math.cos(this.playerYaw) * 0.26,
      this.visualY - 0.12 + bob,
      this.playerZ - Math.cos(this.playerYaw) * 0.42 - Math.sin(this.playerYaw) * 0.26
    );
    this.candleLight.intensity = this.candleOn
      ? Math.max(1.2, (12.5 + flicker) * gutterMult)
      : 0;
  }

  private stepRocks(dt: number): void {
    for (const r of this.rocks) {
      if (!r.active) continue;
      if (!r.grounded) {
        r.vy -= 18.5 * dt;
        const nx = r.x + r.vx * dt;
        const ny = r.y + r.vy * dt;
        const nz = r.z + r.vz * dt;
        const g = worldToGrid(nx, nz);
        if (!isWalkableTile(g.col, g.row)) {
          // Bounce softly off cave wall & emit loud distraction noise!
          r.vx *= -0.35;
          r.vz *= -0.35;
          if (!r.noiseFired) {
            r.noiseFired = true;
            this.audio.playRockClatter(r.x, r.z, this.playerX, this.playerZ, this.playerYaw);
            notifyDooNoise(this.doo, { x: r.x, z: r.z, radius: 24, kind: 'rock' });
          }
        } else {
          r.x = nx;
          r.z = nz;
        }
        r.y = ny;
        if (r.y <= 0.12) {
          r.y = 0.12;
          r.grounded = true;
          r.vx = 0;
          r.vy = 0;
          r.vz = 0;
          if (!r.noiseFired) {
            r.noiseFired = true;
            this.audio.playRockClatter(r.x, r.z, this.playerX, this.playerZ, this.playerYaw);
            notifyDooNoise(this.doo, { x: r.x, z: r.z, radius: 24, kind: 'rock' });
          }
        }
      } else {
        // Player can pick grounded stones back up by walking nearby
        if (Math.hypot(this.playerX - r.x, this.playerZ - r.z) < 1.15 && this.rocksLeft < 6) {
          r.active = false;
          this.rocksLeft += 1;
        }
      }
    }
    this.rocks = this.rocks.filter((r) => r.active);

    // Gentle auto-pebble pickup safeguard so player never gets permanently softlocked
    if (this.rocksLeft < 2) {
      this.rockRefillTimer += dt;
      if (this.rockRefillTimer >= 12) {
        this.rockRefillTimer = 0;
        this.rocksLeft += 1;
      }
    } else {
      this.rockRefillTimer = 0;
    }
  }

  private stepTitleCamera(dt: number): void {
    this.elapsed += dt;
    this.sunStrength = 1.0;
    const sway = Math.sin(this.elapsed * 0.2) * 2.2;
    this.camera.position.set(UNIFIED_CRYSTAL.x + sway, 3.2, UNIFIED_CRYSTAL.z + 6.2);
    this.camera.lookAt(UNIFIED_CRYSTAL.x, 3.3, UNIFIED_CRYSTAL.z);
    this.candleLight.intensity = 0;
    this.handheldCandle.visible = false;
    this.refreshOptics();
    this.world.updateAtmosphere(this.elapsed);
    this.world.syncDoo(this.doo, this.elapsed);
    this.world.syncCrystalState(0.25, false, this.elapsed, 1.0);
  }

  private stepPlaying(dt: number): void {
    this.elapsed += dt;
    this.runElapsedSec += dt;

    // Play out violent close-up Döö catch lunge jumpscare before transitioning to gameover
    if (this.catchLungeTimer > 0) {
      this.catchLungeTimer -= dt;
      const lungeProgress = Math.min(1, (0.68 - this.catchLungeTimer) / 0.25);
      this.jumpscareAlpha = Math.max(0.55, Math.min(1, 0.72 + Math.sin(this.elapsed * 45) * 0.28));
      this.world.syncDoo(this.doo, this.elapsed, lungeProgress);
      this.syncCamera();
      this.emitHud();
      if (this.catchLungeTimer <= 0) {
        this.setMode('gameover');
      }
      return;
    }

    this.turnNoiseLevel = Math.max(0, this.turnNoiseLevel - dt * 1.4);
    this.creakNoiseAccum = Math.max(0, this.creakNoiseAccum - dt);
    this.scareShake = Math.max(0, this.scareShake - dt * 2.1);
    this.candleGutterTimer = Math.max(0, this.candleGutterTimer - dt);
    this.jumpscareAlpha = Math.max(0, this.jumpscareAlpha - dt * 1.55);
    if (this.noticeTimer > 0) {
      this.noticeTimer -= dt;
      if (this.noticeTimer <= 0) {
        this.noticeRu = null;
        this.noticeKy = null;
      }
    }

    // Passing cloud periodically eclipses the sunbeam -> cave plunges into darkness!
    this.sunStrength = computeCloudSunStrength(this.runElapsedSec);
    // Ambient water drips & wind gusts (maskLevel 0..0.72 softens player footsteps & mirror creaks!)
    this.ambientMaskLevel = this.audio.updateAmbient(dt, true);
    const maskFactor = 1 - this.ambientMaskLevel * 0.55;

    // Nearest bronze mirror
    let bestId: string | null = null;
    let bestDist = 2.35;
    for (const m of this.mirrors) {
      const d = Math.hypot(this.playerX - m.x, this.playerZ - m.z);
      if (d < bestDist) {
        bestDist = d;
        bestId = m.id;
      }
    }
    this.nearMirrorId = bestId;

    let moveRight = this.virtualMoveX;
    let moveForward = this.virtualMoveZ;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;

    if (this.turningMirrorId && Math.abs(moveForward) > 0.25) {
      this.turningMirrorId = null;
    }

    const moving = Math.hypot(moveRight, moveForward) > 0.01;
    if (moving && !this.turningMirrorId) {
      const len = Math.max(1, Math.hypot(moveRight, moveForward));
      moveRight /= len;
      moveForward /= len;
      const sprinting =
        !this.crouching &&
        (this.virtualSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
      const speed = this.crouching
        ? UNIFIED_CROUCH_SPEED
        : sprinting
          ? UNIFIED_RUN_SPEED
          : UNIFIED_WALK_SPEED;
      const sinY = Math.sin(this.playerYaw);
      const cosY = Math.cos(this.playerYaw);
      const dx = (-sinY * moveForward + cosY * moveRight) * speed * dt;
      const dz = (-cosY * moveForward - sinY * moveRight) * speed * dt;
      const res = resolveUnifiedMove(this.playerX, this.playerZ, dx, dz, this.mirrors);
      const moved = Math.hypot(res.x - this.playerX, res.z - this.playerZ);
      this.playerX = res.x;
      this.playerZ = res.z;
      this.walkBobPhase += dt * (sprinting ? 11.5 : this.crouching ? 6.0 : 8.2);
      if (moved < 0.001) {
        this.walkBobPhase = THREE.MathUtils.damp(this.walkBobPhase, 0, 10, dt);
        this.stillTimer += dt;
      } else {
        this.stillTimer = 0;
        this.playerStepAccum += moved;
        if (this.playerStepAccum >= (sprinting ? 1.55 : 2.1)) {
          this.playerStepAccum = 0;
          this.audio.playPlayerStep(this.crouching, sprinting);
          if (!this.crouching) {
            notifyDooNoise(this.doo, {
              x: this.playerX,
              z: this.playerZ,
              radius: (sprinting ? 18 : 6.5) * maskFactor,
              kind: sprinting ? 'run' : 'step',
            });
          }
        }
      }
    } else {
      this.walkBobPhase = THREE.MathUtils.damp(this.walkBobPhase, 0, 10, dt);
      this.stillTimer += dt;
    }

    if (this.turningMirrorId) {
      const m = this.mirrors.find((mr) => mr.id === this.turningMirrorId);
      if (m) {
        let tgt = this.mirrorTargetYaw.get(m.id) ?? m.yaw;
        if (Math.abs(moveRight) > 0.05) {
          tgt = Math.max(m.minYaw, Math.min(m.maxYaw, tgt - moveRight * 0.48 * dt));
          this.mirrorTargetYaw.set(m.id, tgt);
        }
        const damped = THREE.MathUtils.damp(m.yaw, tgt, 5.2, dt);
        const maxDelta = 0.85 * dt;
        const stepYaw = Math.max(-maxDelta, Math.min(maxDelta, damped - m.yaw));
        if (Math.abs(stepYaw) > 0.0002) {
          m.yaw += stepYaw;
          const speed = Math.min(1, Math.abs(stepYaw / Math.max(dt, 0.001)) / 0.8);
          this.turnNoiseLevel = Math.max(this.turnNoiseLevel, speed);
          this.audio.playBronzeCreak(speed);
          if (speed > 0.22 && this.creakNoiseAccum <= 0) {
            this.creakNoiseAccum = 0.55;
            notifyDooNoise(this.doo, {
              x: m.x,
              z: m.z,
              radius: (10 + speed * 18) * maskFactor,
              kind: 'creak',
              mirrorId: m.id,
            });
          }
        }
      }
    }

    this.cameraBlend = THREE.MathUtils.damp(this.cameraBlend, this.turningMirrorId ? 1 : 0, 4.2, dt);

    const targetEye = this.crouching ? EYE_HEIGHT_CROUCH : EYE_HEIGHT_STAND;
    this.visualY += (targetEye - this.visualY) * Math.min(1, dt * 8.5);

    this.stepRocks(dt);
    this.refreshOptics();
    this.world.updateAtmosphere(this.elapsed);

    // Charge crystal visual energy when sunbeam strikes it
    if (this.crystalHit && this.sunStrength > 0.25) {
      this.crystalCharge = Math.min(1, this.crystalCharge + dt / 1.5);
    } else if (!this.petrified) {
      this.crystalCharge = Math.max(0, this.crystalCharge - dt * 0.45);
    }

    // Step blind giant Döö!
    const dooRes = stepDooAI(this.doo, {
      dt,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerCrouching: this.crouching,
      candleOn: this.candleOn,
      mirrors: this.mirrors,
      crystalFiring: this.crystalHit,
      sunStrength: this.sunStrength,
    });
    this.dooInPit = dooRes.inPit;
    this.dooDist = dooRes.distToPlayer;

    if (dooRes.stepPlayed) {
      this.audio.playDooFootstep(this.doo.x, this.doo.z, this.playerX, this.playerZ, this.playerYaw);
    }
    if (dooRes.breathPlayed) {
      this.audio.playDooBreath(this.doo.x, this.doo.z, this.playerX, this.playerZ, this.playerYaw);
    }
    if (dooRes.roarPlayed) {
      this.audio.playDooRoar(this.doo.x, this.doo.z, this.playerX, this.playerZ, this.playerYaw);
    }

    if (dooRes.extinguishCandle && this.candleOn) {
      this.candleOn = false;
      this.scareShake = Math.max(this.scareShake, 0.72);
      this.jumpscareAlpha = Math.max(this.jumpscareAlpha, 0.45);
      this.audio.playCandleToggle(false);
      this.showNotice(
        'Дыхание Дөө погасило свечу! [F]',
        'Дөөнүн деми шамды өчүрдү! [F]',
        3.0
      );
    }

    if (dooRes.sabotagedMirrorId) {
      const m = this.mirrors.find((mr) => mr.id === dooRes.sabotagedMirrorId);
      if (m) {
        const nextYaw = Math.max(m.minYaw, Math.min(m.maxYaw, m.yaw + dooRes.sabotageDeltaYaw));
        m.yaw = nextYaw;
        this.mirrorTargetYaw.set(m.id, nextYaw);
        if (this.turningMirrorId === m.id) this.turningMirrorId = null;
        this.showNotice(
          `Дөө сбил ${m.labelRu.split('·')[0].trim()}!`,
          `Дөө ${m.labelKy.split('·')[0].trim()} буруп таштады!`,
          3.2
        );
      }
    }

    if (dooRes.petrifiedJustNow) {
      this.petrified = true;
      this.turningMirrorId = null;
      this.petrifyVictoryDelay = 2.0;
      this.audio.playCrystalChime();
      this.emitHud();
    }

    if (dooRes.caughtPlayer && !this.petrified && this.catchLungeTimer <= 0) {
      // Snap Döö face-to-face at a clean minimum standoff (2.65m) so camera NEVER clips inside his skull
      this.turningMirrorId = null;
      this.cameraBlend = 0;
      const dx = this.doo.x - this.playerX;
      const dz = this.doo.z - this.playerZ;
      const d = Math.hypot(dx, dz) || 1;
      if (d < 2.65) {
        this.doo.x = this.playerX + (dx / d) * 2.65;
        this.doo.z = this.playerZ + (dz / d) * 2.65;
      }
      this.doo.yaw = Math.atan2(this.playerX - this.doo.x, this.playerZ - this.doo.z);
      this.catchLungeTimer = 0.68;
      this.jumpscareAlpha = 1;
      this.scareShake = 1.0;
      this.audio.playCatchLunge();
      this.world.syncDoo(this.doo, this.elapsed, 0.25);
      this.syncCamera();
      this.emitHud();
      return;
    }

    // Proximity heartbeat dread loop when Döö lurks nearby (<11.5m)
    if (!this.petrified && this.dooDist < 11.5) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        const prox = Math.max(0.15, 1 - this.dooDist / 11.5);
        this.audio.playHeartbeat(this.doo.state === 'chase' ? Math.max(0.75, prox) : prox);
        this.scareShake = Math.max(this.scareShake, prox * 0.14);
        this.heartbeatTimer =
          this.doo.state === 'chase' ? 0.36 + (1 - prox) * 0.22 : 0.52 + (1 - prox) * 0.56;
      }
    } else {
      this.heartbeatTimer = Math.min(this.heartbeatTimer, 0.25);
    }

    // Unexpected visceral psychological scares with camera jolt & candle draft gutter
    const startedScare = stepScareDirector(this.scareDir, {
      dt,
      elapsedSec: this.runElapsedSec,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      playerMoving: moving,
      stillTimer: this.stillTimer,
      candleOn: this.candleOn,
      sunStrength: this.sunStrength,
      rocksThrown: this.rocksThrown,
      inDarkness: !this.candleOn || this.sunStrength < 0.25,
      dooDist: dooRes.distToPlayer,
      dooPetrified: this.petrified,
      beamHitX: this.lastBeamHit?.x ?? null,
      beamHitY: this.lastBeamHit?.y ?? null,
      beamHitZ: this.lastBeamHit?.z ?? null,
      beamHitNormalX: this.lastBeamHit?.nx ?? 0,
      beamHitNormalZ: this.lastBeamHit?.nz ?? 1,
    });
    if (startedScare) {
      if (startedScare !== 'echo_step') {
        this.audio.playScareSting(startedScare);
      }
      if (startedScare === 'beam_face') {
        this.scareShake = Math.max(this.scareShake, 0.65);
        this.candleGutterTimer = Math.max(this.candleGutterTimer, 0.45);
        this.jumpscareAlpha = Math.max(this.jumpscareAlpha, 0.36);
      } else if (startedScare === 'dark_eye') {
        this.scareShake = Math.max(this.scareShake, 0.55);
        this.candleGutterTimer = Math.max(this.candleGutterTimer, 0.85);
        this.jumpscareAlpha = Math.max(this.jumpscareAlpha, 0.42);
      } else if (startedScare === 'breathing_rock') {
        this.scareShake = Math.max(this.scareShake, 0.28);
        this.candleGutterTimer = Math.max(this.candleGutterTimer, 0.55);
      } else if (startedScare === 'echo_step') {
        this.scareShake = Math.max(this.scareShake, 0.22);
      } else if (startedScare === 'neat_rock_pile') {
        this.candleGutterTimer = Math.max(this.candleGutterTimer, 0.38);
      }
    }
    if (this.scareDir.echoStepDue && this.scareDir.active) {
      this.audio.playEchoFootstep(
        (Math.random() - 0.5) * 0.65,
        this.scareDir.active.echoPlayedCount
      );
    }

    if (this.petrified) {
      this.petrifyVictoryDelay -= dt;
      if (this.petrifyVictoryDelay <= 0) {
        this.setMode('victory');
        return;
      }
    }

    this.world.syncDoo(this.doo, this.elapsed);
    this.world.syncRocks(this.rocks);
    this.world.syncScares(this.scareDir.active, this.scareDir.pilePos, this.elapsed);
    this.world.syncCrystalState(
      Math.max(this.crystalCharge, this.doo.petrifyProgress),
      this.petrified,
      this.elapsed,
      this.sunStrength
    );
    this.syncCamera();

    this.hudAccum += dt;
    if (this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const room = getUnifiedRoomAt(this.playerX, this.playerZ);
    const nearM = this.nearMirrorId ? this.mirrors.find((m) => m.id === this.nearMirrorId) : null;
    const turnM = this.turningMirrorId ? this.mirrors.find((m) => m.id === this.turningMirrorId) : null;
    this.callbacks.onHudUpdate({
      mode: this.mode,
      hallIndex: 1,
      totalHalls: 1,
      hallNameRu: room.nameRu,
      hallNameKy: room.nameKy,
      mirrorsLit: this.mirrorsLit,
      totalMirrors: this.mirrors.length,
      sealHit: this.crystalHit,
      sealCharge: this.crystalCharge,
      gateOpen: this.crystalHit && this.sunStrength > 0.25,
      transitionAlpha: 0,
      turningMirrorLabelRu: turnM?.labelRu ?? null,
      turningMirrorLabelKy: turnM?.labelKy ?? null,
      nearMirrorLabelRu: nearM?.labelRu ?? null,
      nearMirrorLabelKy: nearM?.labelKy ?? null,
      turnNoiseLevel: this.turnNoiseLevel,
      sunDriftDeg: 0,
      sunStrength: this.sunStrength,
      cloudActive: this.sunStrength < 0.35,
      candleOn: this.candleOn,
      crouching: this.crouching,
      pointerLocked: this.pointerLocked,
      muted: this.muted,
      elapsedSec: this.runElapsedSec,
      isSoftwareGl: this.isSoftwareGl,
      rocksLeft: this.rocksLeft,
      dooState: this.doo.state,
      dooDist: Math.round(this.dooDist),
      dooInPit: this.dooInPit,
      dooPetrifyPct: Math.round(this.doo.petrifyProgress * 100),
      dooPetrified: this.petrified,
      noticeRu: this.noticeRu,
      noticeKy: this.noticeKy,
      jumpscareAlpha: this.jumpscareAlpha,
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
      if (this.turningMirrorId) {
        this.turningMirrorId = null;
        this.emitHud();
        return;
      }
      this.setMode('paused');
      return;
    }
    this.keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'KeyE') this.toggleInteract();
    if (e.code === 'KeyF') this.toggleFlashlight();
    if (e.code === 'KeyG') this.throwRock();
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
    this.ensureAudio();
    if (!this.pointerLocked) {
      safeRequestPointerLock(this.renderer.domElement, this.lastPointerLockExitMs);
    }
  };

  private onTouchStart = (e: TouchEvent): void => {
    if (this.mode !== 'playing' || this.touchControlsEnabled || e.touches.length === 0) return;
    this.ensureAudio();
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
