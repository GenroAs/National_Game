export const JAILOO_HALF_WIDTH = 46;
export const JAILOO_START_Z = 0;
export const JAILOO_GOAL_Z = -128;

export const JAILOO_SPAWN = {
  x: 0,
  z: -1.5,
  yaw: 0, // facing -Z toward grandmother's yurt
};

export interface JailooLandmark {
  x: number;
  z: number;
  radius: number;
  kind: 'yurt' | 'boulder' | 'balbal' | 'tree' | 'hearth';
  scale: number;
  rotY: number;
}

/**
 * Deterministic rolling alpine jailoo heightfield (meters).
 * Flat near both camp yurts and gently dips across the future river zone (z = -50..-58).
 */
export function jailooTerrainHeight(x: number, z: number): number {
  const absX = Math.abs(x);
  // Gentle pastoral undulation across the meadow
  let h =
    Math.sin(x * 0.068 + z * 0.042) * 0.62 +
    Math.cos(x * 0.045 - z * 0.075) * 0.48 +
    Math.sin((x + z) * 0.11) * 0.18;

  // Flatten starting camp area & grandmother's yurt pad
  const startDist = Math.hypot(x, z - 2);
  const startFlat = Math.max(0, Math.min(1, (startDist - 4.5) / 9));
  const goalDist = Math.hypot(x, z - JAILOO_GOAL_Z);
  const goalFlat = Math.max(0, Math.min(1, (goalDist - 5.5) / 10));
  h *= startFlat * goalFlat;

  // Rise smoothly into enclosing mountain foothills beyond corridor edge
  if (absX > 22) {
    const t = (absX - 22) / 28;
    h += t * t * 9.5;
  }
  if (z > 14) {
    const t = (z - 14) / 20;
    h += t * t * 8.0;
  }
  if (z < JAILOO_GOAL_Z - 14) {
    const t = (JAILOO_GOAL_Z - 14 - z) / 24;
    h += t * t * 11.0;
  }

  return h;
}

/** Gentle winding S-curve across the foggy meadow carrying the smoke scent trail toward grandma's yurt */
export function smokeTrailPoint(t: number): { x: number; z: number } {
  const clamped = Math.max(0, Math.min(1, t));
  const z = 1.5 + (JAILOO_GOAL_Z - 1.5) * clamped;
  const x =
    Math.sin(clamped * Math.PI * 2.2) * 5.8 * Math.sin(clamped * Math.PI) +
    Math.sin(clamped * Math.PI * 4.5) * 1.4 * Math.sin(clamped * Math.PI);
  return { x, z };
}

/** Returns friendly zone label for the HUD based on player z progress */
export function getJailooZone(z: number): { nameRu: string; nameKy: string } {
  if (z > -20) {
    return { nameRu: 'Соседнее стойбище', nameKy: 'Коңшу жайлоо' };
  }
  if (z > -98) {
    return { nameRu: 'Туманный луг', nameKy: 'Тумандуу шалбаа' };
  }
  return { nameRu: 'Подступы к юрте бабушки', nameKy: 'Чоң эненин боз үйүнүн жаны' };
}

export const JAILOO_YURTS: ReadonlyArray<JailooLandmark> = [
  // Starting camp yurt behind the player
  { x: -4.2, z: 5.4, radius: 3.1, kind: 'yurt', scale: 1.0, rotY: 0.45 },
  { x: 0.0, z: 2.2, radius: 0.85, kind: 'hearth', scale: 1.0, rotY: 0 },
  // Distant neighbor yurt silhouetted on left ridge
  { x: -16.5, z: -26.0, radius: 3.0, kind: 'yurt', scale: 0.92, rotY: 1.1 },
  // Distant abandoned yurt on right slope
  { x: 18.2, z: -74.0, radius: 3.0, kind: 'yurt', scale: 0.95, rotY: -0.9 },
  // Grandmother's dark unlit yurt (Stage 4 goal silhouette!)
  { x: 0.0, z: JAILOO_GOAL_Z, radius: 3.25, kind: 'yurt', scale: 1.08, rotY: 0 },
];

/** Deterministic pseudo-random helper */
function hash2(i: number, salt: number): number {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Weathered steppe stone balbals standing silently along the foggy trail */
export const JAILOO_BALBALS: ReadonlyArray<JailooLandmark> = [
  { x: -7.2, z: -18.5, radius: 0.48, kind: 'balbal', scale: 1.05, rotY: 0.35 },
  { x: -9.8, z: -20.2, radius: 0.45, kind: 'balbal', scale: 0.88, rotY: 0.55 },
  { x: 8.4, z: -38.0, radius: 0.5, kind: 'balbal', scale: 1.12, rotY: -0.4 },
  { x: 10.6, z: -40.5, radius: 0.44, kind: 'balbal', scale: 0.94, rotY: -0.25 },
  { x: -6.4, z: -64.0, radius: 0.48, kind: 'balbal', scale: 1.08, rotY: 0.2 },
  { x: 6.2, z: -84.0, radius: 0.5, kind: 'balbal', scale: 1.15, rotY: -0.35 },
  { x: -4.8, z: -102.0, radius: 0.46, kind: 'balbal', scale: 1.0, rotY: 0.15 },
];

/** Scattered boulders framing the pasture without blocking the main trail */
export const JAILOO_BOULDERS: ReadonlyArray<JailooLandmark> = Array.from({ length: 34 }, (_, i) => {
  const side = i % 2 === 0 ? -1 : 1;
  const t = hash2(i, 1);
  const z = -6 - t * 116;
  const trail = smokeTrailPoint((1.5 - z) / (1.5 - JAILOO_GOAL_Z));
  const offset = 5.5 + hash2(i, 2) * 20;
  return {
    x: trail.x + side * offset,
    z,
    radius: 0.75 + hash2(i, 3) * 0.85,
    kind: 'boulder' as const,
    scale: 0.7 + hash2(i, 4) * 1.15,
    rotY: hash2(i, 5) * Math.PI * 2,
  };
});

/** Sparse twisted alpine juniper (archa) trees along meadow ridges */
export const JAILOO_TREES: ReadonlyArray<JailooLandmark> = Array.from({ length: 30 }, (_, i) => {
  const side = i % 2 === 0 ? -1 : 1;
  const z = 4 - hash2(i, 11) * 136;
  const trail = smokeTrailPoint(Math.max(0, Math.min(1, (1.5 - z) / (1.5 - JAILOO_GOAL_Z))));
  const offset = 10.5 + hash2(i, 12) * 22;
  return {
    x: trail.x + side * offset,
    z,
    radius: 0.65,
    kind: 'tree' as const,
    scale: 0.85 + hash2(i, 13) * 0.9,
    rotY: hash2(i, 14) * Math.PI * 2,
  };
});

const ALL_SOLID_COLLIDERS: ReadonlyArray<JailooLandmark> = [
  ...JAILOO_YURTS,
  ...JAILOO_BALBALS,
  ...JAILOO_BOULDERS,
  ...JAILOO_TREES,
];

export const JAILOO_WALK_SPEED = 4.0;
export const JAILOO_RUN_SPEED = 6.35;
export const JAILOO_QUIET_SPEED = 2.05;
const PLAYER_RADIUS = 0.5;

/** Resolve horizontal player movement smoothly against pasture bounds & props */
export function resolveJailooMove(
  x: number,
  z: number,
  dx: number,
  dz: number
): { x: number; z: number } {
  let nx = Math.max(-JAILOO_HALF_WIDTH + 10, Math.min(JAILOO_HALF_WIDTH - 10, x + dx));
  let nz = Math.max(JAILOO_GOAL_Z - 2, Math.min(9.5, z + dz));

  for (const obj of ALL_SOLID_COLLIDERS) {
    // Allow player to walk right up to grandmother's yurt doorway threshold to trigger arrival
    const isGoalYurt = obj.kind === 'yurt' && obj.z === JAILOO_GOAL_Z;
    const minDist = (isGoalYurt ? obj.radius - 0.15 : obj.radius) + PLAYER_RADIUS;
    const ox = nx - obj.x;
    const oz = nz - obj.z;
    const d = Math.hypot(ox, oz);
    if (d < minDist && d > 0.0001) {
      const push = minDist - d;
      nx += (ox / d) * push;
      nz += (oz / d) * push;
    }
  }
  return { x: nx, z: nz };
}
