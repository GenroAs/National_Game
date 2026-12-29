import {
  AABB2D,
  AlbastyState,
  CircleCollider,
  GraphicsQuality,
  Language,
  PlayerStance,
  SaveProgress,
  Vec2,
} from './types';
import { ControlModePreference } from './inputMode';

export const SAVE_STORAGE_KEY = 'muras_burana_save_v2';

export const MAX_DT = 0.05;
export const PLAYER_RADIUS = 0.36;
export const WALK_SPEED = 2.8;
export const RUN_SPEED = 5.0;
export const CROUCH_SPEED = 1.6;
export const EYE_HEIGHT_STAND = 1.68;
export const EYE_HEIGHT_CROUCH = 1.02;

export function clampDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0.016;
  return Math.min(rawDt, MAX_DT);
}

export interface PlayerMoveInput {
  moveSpeed: number;
  stance: PlayerStance;
  running: boolean;
  flashlightOn: boolean;
  holdingBreath: boolean;
}

export function computeNoiseRadius(input: PlayerMoveInput): number {
  if (input.stance === 'hidden') {
    return input.holdingBreath ? 0 : 2.2;
  }
  if (input.moveSpeed < 0.08) {
    return 0.6;
  }
  if (input.stance === 'crouching') {
    return 2.6;
  }
  if (input.running) {
    return 14.5;
  }
  return 6.8;
}

export function computeDetectionScore(params: {
  distance: number;
  inVisionCone: boolean;
  hasLineOfSight: boolean;
  stance: PlayerStance;
  flashlightOn: boolean;
  noiseRadius: number;
  holdingBreath: boolean;
  wardrobeMemoryCount: number;
}): number {
  const {
    distance,
    inVisionCone,
    hasLineOfSight,
    stance,
    flashlightOn,
    noiseRadius,
    holdingBreath,
    wardrobeMemoryCount,
  } = params;

  if (stance === 'hidden') {
    // Albasty can only sense a hidden player if she remembers the wardrobe and is very close while breathing
    const baseHearDist = 2.1 + Math.min(wardrobeMemoryCount, 4) * 0.7;
    if (distance <= baseHearDist && !holdingBreath) {
      return 0.85 * (1 - distance / (baseHearDist + 0.8));
    }
    return 0;
  }

  let score = 0;

  // Hearing contribution
  if (distance <= noiseRadius) {
    const hearStrength = 1 - distance / Math.max(noiseRadius, 0.1);
    score = Math.max(score, hearStrength * 0.95);
  }

  // Sight contribution
  if (hasLineOfSight && inVisionCone) {
    const sightRange =
      (stance === 'crouching' ? 8.5 : 14.0) + (flashlightOn ? 7.5 : 0);
    if (distance <= sightRange) {
      const sightStrength = (1 - distance / sightRange) * (flashlightOn ? 1.45 : 1.05);
      score = Math.max(score, sightStrength);
    }
  }

  // Extremely close proximity sense even outside cone
  if (distance < 2.2 && hasLineOfSight) {
    score = Math.max(score, 1.0);
  }

  return Math.max(0, Math.min(1.5, score));
}

export function updateStamina(
  current: number,
  running: boolean,
  moving: boolean,
  dt: number
): number {
  if (running && moving) {
    return Math.max(0, current - 24 * dt);
  }
  return Math.min(100, current + 16 * dt);
}

export function updateBattery(
  current: number,
  flashlightOn: boolean,
  dt: number
): { battery: number; forcedOff: boolean } {
  if (!flashlightOn) return { battery: current, forcedOff: false };
  const next = Math.max(0, current - 1.35 * dt);
  return { battery: next, forcedOff: next <= 0 };
}

export function updateBreath(
  current: number,
  holdingBreath: boolean,
  isHidden: boolean,
  dt: number
): { breath: number; exhausted: boolean } {
  if (isHidden && holdingBreath) {
    const next = Math.max(0, current - 18.5 * dt);
    return { breath: next, exhausted: next <= 0 };
  }
  return { breath: Math.min(100, current + 22 * dt), exhausted: false };
}

export function resolveCircleVsAABB(
  pos: Vec2,
  radius: number,
  box: AABB2D
): Vec2 {
  const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
  const dx = pos.x - closestX;
  const dz = pos.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) return pos;

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    return { x: pos.x + (dx / dist) * push, z: pos.z + (dz / dist) * push };
  }

  // Center is inside box: push out along shallowest axis
  const left = pos.x - box.minX;
  const right = box.maxX - pos.x;
  const top = pos.z - box.minZ;
  const bottom = box.maxZ - pos.z;
  const minPen = Math.min(left, right, top, bottom);
  if (minPen === left) return { x: box.minX - radius, z: pos.z };
  if (minPen === right) return { x: box.maxX + radius, z: pos.z };
  if (minPen === top) return { x: pos.x, z: box.minZ - radius };
  return { x: pos.x, z: box.maxZ + radius };
}

export function resolveCircleVsCircle(
  pos: Vec2,
  radius: number,
  other: CircleCollider
): Vec2 {
  const dx = pos.x - other.x;
  const dz = pos.z - other.z;
  const minDist = radius + other.radius;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) return pos;
  if (distSq < 1e-8) return { x: other.x + minDist, z: other.z };
  const dist = Math.sqrt(distSq);
  const push = minDist - dist;
  return { x: pos.x + (dx / dist) * push, z: pos.z + (dz / dist) * push };
}

export function resolveCollisions(
  pos: Vec2,
  radius: number,
  boxes: AABB2D[],
  circles: CircleCollider[],
  worldRadius: number
): Vec2 {
  let out = { x: pos.x, z: pos.z };
  for (let iter = 0; iter < 2; iter++) {
    for (const box of boxes) {
      out = resolveCircleVsAABB(out, radius, box);
    }
    for (const circle of circles) {
      out = resolveCircleVsCircle(out, radius, circle);
    }
    const dist = Math.hypot(out.x, out.z);
    if (dist > worldRadius) {
      const s = worldRadius / dist;
      out = { x: out.x * s, z: out.z * s };
    }
  }
  return out;
}

export interface AlbastyAIMemory {
  state: AlbastyState;
  suspicion: number; // 0..100
  stateTimer: number;
  waypointIndex: number;
  lastKnownTarget: Vec2 | null;
  wardrobeMemoryCount: number;
  sawPlayerEnterWardrobe: boolean;
  inspectingWardrobe: boolean;
}

export interface AlbastyTickContext {
  dt: number;
  distanceToPlayer: number;
  detectionScore: number;
  playerHidden: boolean;
  playerHoldingBreath: boolean;
  wardrobePos: Vec2;
  reachedTarget: boolean;
  hairCollected: boolean;
}

export function createInitialAlbastyAI(): AlbastyAIMemory {
  return {
    state: 'patrol',
    suspicion: 0,
    stateTimer: 0,
    waypointIndex: 0,
    lastKnownTarget: null,
    wardrobeMemoryCount: 0,
    sawPlayerEnterWardrobe: false,
    inspectingWardrobe: false,
  };
}

export function stepAlbastyAI(
  ai: AlbastyAIMemory,
  playerPos: Vec2,
  ctx: AlbastyTickContext,
  waypointCount: number
): AlbastyAIMemory {
  if (ctx.hairCollected) {
    return { ...ai, state: 'banished', suspicion: 0, inspectingWardrobe: false };
  }

  let {
    state,
    suspicion,
    stateTimer,
    waypointIndex,
    lastKnownTarget,
    sawPlayerEnterWardrobe,
    inspectingWardrobe,
  } = ai;

  stateTimer += ctx.dt;

  // Update suspicion smoothly
  if (ctx.detectionScore > 0.25) {
    suspicion = Math.min(100, suspicion + ctx.detectionScore * 58 * ctx.dt);
  } else {
    suspicion = Math.max(0, suspicion - 13 * ctx.dt);
  }

  if (state === 'patrol') {
    inspectingWardrobe = false;
    if (ctx.detectionScore >= 0.72 || suspicion >= 75) {
      state = 'chase';
      stateTimer = 0;
      lastKnownTarget = { x: playerPos.x, z: playerPos.z };
    } else if (ctx.detectionScore >= 0.32 || suspicion >= 35) {
      state = 'investigate';
      stateTimer = 0;
      lastKnownTarget = { x: playerPos.x, z: playerPos.z };
    } else if (ctx.reachedTarget) {
      state = 'combing';
      stateTimer = 0;
    }
  } else if (state === 'combing') {
    // Albasty pauses to comb her long hair and whisper
    inspectingWardrobe = false;
    if (ctx.detectionScore >= 0.72 || suspicion >= 70) {
      state = 'chase';
      stateTimer = 0;
      lastKnownTarget = { x: playerPos.x, z: playerPos.z };
    } else if (ctx.detectionScore >= 0.35 || suspicion >= 35) {
      state = 'investigate';
      stateTimer = 0;
      lastKnownTarget = { x: playerPos.x, z: playerPos.z };
    } else if (stateTimer >= 3.6) {
      state = 'patrol';
      stateTimer = 0;
      waypointIndex = (waypointIndex + 1) % Math.max(1, waypointCount);
    }
  } else if (state === 'investigate') {
    if (ctx.detectionScore >= 0.72 || suspicion >= 78) {
      state = 'chase';
      stateTimer = 0;
      lastKnownTarget = { x: playerPos.x, z: playerPos.z };
    } else if (ctx.detectionScore >= 0.3) {
      lastKnownTarget = { x: playerPos.x, z: playerPos.z };
      stateTimer = 0;
    } else if (ctx.reachedTarget || stateTimer > 7.0) {
      state = 'search';
      stateTimer = 0;
      // Check wardrobe if player used it frequently
      if (ai.wardrobeMemoryCount >= 2) {
        lastKnownTarget = { x: ctx.wardrobePos.x, z: ctx.wardrobePos.z };
        inspectingWardrobe = true;
      }
    }
  } else if (state === 'chase') {
    if (ctx.playerHidden) {
      if (sawPlayerEnterWardrobe || ai.wardrobeMemoryCount >= 2) {
        // She knows where you went!
        lastKnownTarget = { x: ctx.wardrobePos.x, z: ctx.wardrobePos.z };
        state = 'search';
        stateTimer = 0;
        inspectingWardrobe = true;
      } else {
        state = 'search';
        stateTimer = 0;
      }
    } else if (ctx.detectionScore >= 0.45) {
      lastKnownTarget = { x: playerPos.x, z: playerPos.z };
      stateTimer = 0;
    } else if (stateTimer > 5.0 || ctx.reachedTarget) {
      state = 'search';
      stateTimer = 0;
    }
  } else if (state === 'search') {
    if (!ctx.playerHidden && (ctx.detectionScore >= 0.72 || suspicion >= 75)) {
      state = 'chase';
      stateTimer = 0;
      lastKnownTarget = { x: playerPos.x, z: playerPos.z };
      inspectingWardrobe = false;
    } else if (
      ctx.playerHidden &&
      inspectingWardrobe &&
      !ctx.playerHoldingBreath &&
      ctx.distanceToPlayer < 2.6 &&
      stateTimer > 1.0
    ) {
      // Heard breathing inside the wardrobe!
      suspicion = 100;
      state = 'chase';
      stateTimer = 0;
    } else if (stateTimer >= (inspectingWardrobe ? 5.2 : 4.2)) {
      state = 'patrol';
      stateTimer = 0;
      inspectingWardrobe = false;
      sawPlayerEnterWardrobe = false;
      waypointIndex = (waypointIndex + 1) % Math.max(1, waypointCount);
    }
  }

  return {
    state,
    suspicion,
    stateTimer,
    waypointIndex,
    lastKnownTarget,
    wardrobeMemoryCount: ai.wardrobeMemoryCount,
    sawPlayerEnterWardrobe,
    inspectingWardrobe,
  };
}

export function getAlbastySpeed(state: AlbastyState): number {
  switch (state) {
    case 'patrol':
      return 1.55;
    case 'combing':
      return 0;
    case 'investigate':
      return 2.25;
    case 'search':
      return 1.9;
    case 'chase':
      return 3.75;
    case 'banished':
      return 0;
  }
}

export const DEFAULT_EXPOSURE = 1.05;
export const DEFAULT_AMBIENT_LEVEL = 0.02;
export const DEFAULT_FOG_DENSITY = 0.24;

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function defaultSaveProgress(): SaveProgress {
  return {
    version: 1,
    unlockedStage: 1,
    buranaCleared: false,
    bestTimeSec: null,
    language: 'ru',
    quality: 'medium',
    muted: false,
    tabletRead: false,
    exposure: DEFAULT_EXPOSURE,
    ambientLevel: DEFAULT_AMBIENT_LEVEL,
    fogDensity: DEFAULT_FOG_DENSITY,
    controlMode: 'auto',
  };
}

export function parseSaveProgress(raw: string | null): SaveProgress {
  if (!raw) return defaultSaveProgress();
  try {
    const parsed = JSON.parse(raw) as Partial<SaveProgress>;
    const lang: Language = parsed.language === 'ky' ? 'ky' : 'ru';
    const quality: GraphicsQuality =
      parsed.quality === 'low' || parsed.quality === 'high' ? parsed.quality : 'medium';
    const controlMode: ControlModePreference =
      parsed.controlMode === 'touch' || parsed.controlMode === 'desktop'
        ? parsed.controlMode
        : 'auto';
    return {
      version: 1,
      unlockedStage:
        typeof parsed.unlockedStage === 'number' && parsed.unlockedStage >= 1
          ? Math.min(5, Math.floor(parsed.unlockedStage))
          : 1,
      buranaCleared: Boolean(parsed.buranaCleared),
      bestTimeSec:
        typeof parsed.bestTimeSec === 'number' && Number.isFinite(parsed.bestTimeSec) && parsed.bestTimeSec > 0
          ? parsed.bestTimeSec
          : null,
      language: lang,
      quality,
      muted: Boolean(parsed.muted),
      tabletRead: Boolean(parsed.tabletRead),
      exposure: clampNumber(parsed.exposure, 0.5, 2.0, DEFAULT_EXPOSURE),
      ambientLevel: clampNumber(parsed.ambientLevel, 0.02, 0.6, DEFAULT_AMBIENT_LEVEL),
      fogDensity: clampNumber(parsed.fogDensity, 0.04, 0.24, DEFAULT_FOG_DENSITY),
      controlMode,
    };
  } catch {
    return defaultSaveProgress();
  }
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}
