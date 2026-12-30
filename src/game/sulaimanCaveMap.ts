import {
  CavePillarObstacle,
  CaveWallSegment,
  MirrorConfig,
  SolarSealConfig,
  computeIdealMirrorYaw,
} from './sunBeamOptics';

export const CAVE_PLAYER_RADIUS = 0.36;
export const CAVE_WALK_SPEED = 3.05;
export const CAVE_RUN_SPEED = 5.1;
export const CAVE_CROUCH_SPEED = 1.65;
export const CAVE_MIRROR_RADIUS = 0.56;
export const CAVE_MIRROR_STAND_RADIUS = 0.56;
export const CAVE_BEAM_HEIGHT = 1.56;

export interface CaveOverviewCamera {
  pos: { x: number; y: number; z: number };
  look: { x: number; y: number; z: number };
}

export interface CaveHallDef {
  id: string;
  index: number; // 1-based display index
  nameRu: string;
  nameKy: string;
  bgColor: string;
  fogColor: string;
  fogFar: number;
  wallTint: string;
  floorTint: string;
  wetStoneTint: string;
  floorRadius: number;
  domeRadius: number;
  wallHeight: number;
  hasCentralDais: boolean;
  sunSource: { x: number; y: number; z: number };
  spawn: { x: number; z: number; yaw: number };
  seal: SolarSealConfig;
  gateWallIndex: number;
  polygon: ReadonlyArray<{ x: number; z: number }>;
  walls: readonly CaveWallSegment[];
  pillars: readonly CavePillarObstacle[];
  pools: ReadonlyArray<{ x: number; z: number; rx: number; rz: number }>;
  alcoves: ReadonlyArray<{ x: number; z: number; rotY: number }>;
  createMirrors: () => MirrorConfig[];
  getOverviewCamera: (mirrorId: string) => CaveOverviewCamera;
}

function buildWalls(poly: ReadonlyArray<{ x: number; z: number }>): readonly CaveWallSegment[] {
  return poly.map((pt, idx) => {
    const next = poly[(idx + 1) % poly.length];
    return { x1: pt.x, z1: pt.z, x2: next.x, z2: next.z };
  });
}

function buildMirrorChain(
  sunSource: { x: number; y: number; z: number },
  seal: SolarSealConfig,
  specs: ReadonlyArray<{
    id: string;
    labelRu: string;
    labelKy: string;
    x: number;
    z: number;
    initOffset: number;
  }>
): MirrorConfig[] {
  const result: MirrorConfig[] = [];
  for (let i = 0; i < specs.length; i++) {
    const cur = specs[i];
    const prev = i === 0 ? sunSource : specs[i - 1];
    const next = i < specs.length - 1 ? specs[i + 1] : seal;
    const inDir = { x: cur.x - prev.x, z: cur.z - prev.z };
    const outDir = { x: next.x - cur.x, z: next.z - cur.z };
    const ideal = computeIdealMirrorYaw(inDir, outDir);
    result.push({
      id: cur.id,
      labelRu: cur.labelRu,
      labelKy: cur.labelKy,
      x: cur.x,
      y: CAVE_BEAM_HEIGHT,
      z: cur.z,
      yaw: ideal + cur.initOffset,
      initialYaw: ideal + cur.initOffset,
      idealYaw: ideal,
      radius: CAVE_MIRROR_RADIUS,
      minYaw: ideal - 1.25,
      maxYaw: ideal + 1.25,
    });
  }
  return result;
}

// =========================================================================
// HALL 1 — «Пещера Первого Луча» (2 bronze mirrors, Z-path)
// =========================================================================
export const HALL1_SUN_SOURCE = { x: -6.8, y: 5.4, z: 6.2 };
export const HALL1_SPAWN = { x: 0.0, z: 7.4, yaw: 0.0 };
export const HALL1_SEAL: SolarSealConfig = {
  id: 'seal_hall_1',
  x: 3.6,
  y: CAVE_BEAM_HEIGHT,
  z: -8.2,
  normalX: -0.378,
  normalZ: 0.926,
  radius: 0.88,
};
export const HALL1_POLYGON: ReadonlyArray<{ x: number; z: number }> = [
  { x: -3.8, z: 9.8 },
  { x: 4.4, z: 9.6 },
  { x: 8.6, z: 6.2 },
  { x: 9.4, z: -1.8 },
  { x: 6.1, z: -7.18 }, // east jamb of Solar Seal Gate
  { x: 1.1, z: -9.22 }, // west jamb (midpoint 3.6, -8.2)
  { x: -3.6, z: -8.8 },
  { x: -8.2, z: -6.4 },
  { x: -9.4, z: -0.8 },
  { x: -8.8, z: 5.8 },
];
export const HALL1_WALLS = buildWalls(HALL1_POLYGON);
export const HALL1_PILLARS: readonly CavePillarObstacle[] = [
  { x: -5.8, z: 1.4, radius: 0.72 },
  { x: 5.2, z: 2.6, radius: 0.84 },
  { x: 4.8, z: -2.2, radius: 0.68 },
  { x: -2.4, z: -6.7, radius: 0.78 },
  { x: 1.4, z: 5.4, radius: 0.56 },
];
export const HALL1_POOLS: ReadonlyArray<{ x: number; z: number; rx: number; rz: number }> = [
  { x: -3.8, z: 4.8, rx: 1.85, rz: 1.35 },
  { x: 1.6, z: -2.8, rx: 2.25, rz: 1.6 },
  { x: 6.2, z: 0.4, rx: 1.3, rz: 1.85 },
];
export const HALL1_ALCOVE = { x: 8.6, z: 2.4 };

export function createHall1Mirrors(): MirrorConfig[] {
  return buildMirrorChain(HALL1_SUN_SOURCE, HALL1_SEAL, [
    { id: 'm1', labelRu: 'Первое зеркало', labelKy: 'Биринчи күзгү', x: 0.4, z: 1.0, initOffset: 0.48 },
    { id: 'm2', labelRu: 'Второе зеркало', labelKy: 'Экинчи күзгү', x: -4.6, z: -3.4, initOffset: -0.56 },
  ]);
}

export const HALL_1: CaveHallDef = {
  id: 'hall_1',
  index: 1,
  nameRu: 'Пещера Первого Луча',
  nameKy: 'Биринчи нур үңкүрү',
  bgColor: '#090f18',
  fogColor: '#0a111c',
  fogFar: 21.5,
  wallTint: '#6b727d',
  floorTint: '#52575e',
  wetStoneTint: '#464d56',
  floorRadius: 12.2,
  domeRadius: 11.6,
  wallHeight: 7.4,
  hasCentralDais: false,
  sunSource: HALL1_SUN_SOURCE,
  spawn: HALL1_SPAWN,
  seal: HALL1_SEAL,
  gateWallIndex: 4,
  polygon: HALL1_POLYGON,
  walls: HALL1_WALLS,
  pillars: HALL1_PILLARS,
  pools: HALL1_POOLS,
  alcoves: [{ x: HALL1_ALCOVE.x, z: HALL1_ALCOVE.z, rotY: 0 }],
  createMirrors: createHall1Mirrors,
  getOverviewCamera: (mirrorId) => {
    if (mirrorId === 'm2') {
      return {
        pos: { x: -3.2, y: 5.2, z: 2.2 },
        look: { x: -0.2, y: 1.5, z: -5.6 },
      };
    }
    return {
      pos: { x: 4.8, y: 5.2, z: 5.0 },
      look: { x: -1.6, y: 1.45, z: -1.5 },
    };
  },
};

// =========================================================================
// HALL 2 — «Зал Трёх Отражений» (3 bronze mirrors, W-path)
// =========================================================================
const HALL2_SUN_SOURCE = { x: -7.8, y: 5.8, z: 7.4 };
const HALL2_SEAL: SolarSealConfig = {
  id: 'seal_hall_2',
  x: -0.6,
  y: CAVE_BEAM_HEIGHT,
  z: -9.4,
  normalX: 0,
  normalZ: 1,
  radius: 0.88,
};
const HALL2_POLYGON: ReadonlyArray<{ x: number; z: number }> = [
  { x: -4.4, z: 10.4 },
  { x: 4.6, z: 10.2 },
  { x: 9.8, z: 6.4 },
  { x: 10.6, z: -0.8 },
  { x: 8.4, z: -7.2 },
  { x: 2.0, z: -9.4 },   // east jamb of Solar Seal Gate (midpoint -0.6, -9.4)
  { x: -3.2, z: -9.4 },  // west jamb
  { x: -8.6, z: -7.0 },
  { x: -10.6, z: -0.6 },
  { x: -9.6, z: 6.6 },
];
const HALL2_PILLARS: readonly CavePillarObstacle[] = [
  { x: -6.2, z: 3.8, radius: 0.68 },
  { x: 7.0, z: 5.2, radius: 0.74 },
  { x: 7.8, z: -4.6, radius: 0.72 },
  { x: -6.4, z: -5.4, radius: 0.72 },
  { x: -1.8, z: 7.4, radius: 0.56 },
];

export const HALL_2: CaveHallDef = {
  id: 'hall_2',
  index: 2,
  nameRu: 'Зал Трёх Отражений',
  nameKy: 'Үч чагылуу залы',
  bgColor: '#070d16',
  fogColor: '#09111b',
  fogFar: 23.0,
  wallTint: '#5d6978',
  floorTint: '#48505a',
  wetStoneTint: '#3e4a56',
  floorRadius: 13.4,
  domeRadius: 12.8,
  wallHeight: 7.9,
  hasCentralDais: false,
  sunSource: HALL2_SUN_SOURCE,
  spawn: { x: 1.4, z: 8.2, yaw: 0.25 },
  seal: HALL2_SEAL,
  gateWallIndex: 5,
  polygon: HALL2_POLYGON,
  walls: buildWalls(HALL2_POLYGON),
  pillars: HALL2_PILLARS,
  pools: [
    { x: -3.4, z: -4.2, rx: 2.1, rz: 1.5 },
    { x: 3.2, z: 3.0, rx: 1.9, rz: 1.4 },
    { x: -7.8, z: 2.6, rx: 1.4, rz: 1.8 },
  ],
  alcoves: [
    { x: 9.8, z: 1.8, rotY: 0 },
    { x: -9.8, z: -3.6, rotY: Math.PI },
  ],
  createMirrors: () =>
    buildMirrorChain(HALL2_SUN_SOURCE, HALL2_SEAL, [
      { id: 'm1', labelRu: 'Первое зеркало', labelKy: 'Биринчи күзгү', x: -1.4, z: 3.4, initOffset: 0.45 },
      { id: 'm2', labelRu: 'Второе зеркало', labelKy: 'Экинчи күзгү', x: -6.4, z: -0.8, initOffset: -0.52 },
      { id: 'm3', labelRu: 'Третье зеркало', labelKy: 'Үчүнчү күзгү', x: 4.8, z: -1.4, initOffset: 0.50 },
    ]),
  getOverviewCamera: (mirrorId) => {
    if (mirrorId === 'm2') {
      return {
        pos: { x: -2.8, y: 5.5, z: 5.6 },
        look: { x: -0.8, y: 1.5, z: -1.2 },
      };
    }
    if (mirrorId === 'm3') {
      return {
        pos: { x: 7.6, y: 5.6, z: 2.2 },
        look: { x: 2.0, y: 1.5, z: -5.4 },
      };
    }
    return {
      pos: { x: 3.6, y: 5.5, z: 5.4 },
      look: { x: -3.6, y: 1.5, z: 1.2 },
    };
  },
};

// =========================================================================
// HALL 3 — «Чертог Каменного Дөө» (4 bronze mirrors around central dais)
// Final beam M4 -> Seal crosses dead center (0, 0) over the dais!
// =========================================================================
const HALL3_SUN_SOURCE = { x: -8.6, y: 6.2, z: 8.2 };
const h3NormLen = Math.hypot(6.2, 5.2);
const h3Nx = 6.2 / h3NormLen;
const h3Nz = 5.2 / h3NormLen;
const HALL3_SEAL: SolarSealConfig = {
  id: 'seal_hall_3',
  x: -6.2,
  y: CAVE_BEAM_HEIGHT,
  z: -5.2,
  normalX: h3Nx,
  normalZ: h3Nz,
  radius: 0.92,
};
const HALL3_POLYGON: ReadonlyArray<{ x: number; z: number }> = [
  { x: -4.8, z: 11.0 },
  { x: 5.0, z: 10.8 },
  { x: 10.8, z: 6.8 },
  { x: 11.4, z: -0.4 },
  { x: 9.8, z: -7.6 },
  { x: 4.4, z: -10.8 },
  { x: -2.4, z: -10.6 },
  { x: -4.59, z: -7.12 }, // north jamb of Solar Seal Gate (midpoint -6.2, -5.2)
  { x: -7.81, z: -3.28 }, // south jamb
  { x: -11.0, z: -0.2 },
  { x: -10.2, z: 7.2 },
];
const HALL3_PILLARS: readonly CavePillarObstacle[] = [
  { x: -6.2, z: 3.6, radius: 0.72 },
  { x: 8.6, z: -2.8, radius: 0.72 },
  { x: 0.6, z: -8.8, radius: 0.74 },
  { x: 3.8, z: 8.8, radius: 0.62 },
  { x: -8.8, z: -2.8, radius: 0.62 },
  { x: 9.2, z: 3.2, radius: 0.6 },
];

export const HALL_3: CaveHallDef = {
  id: 'hall_3',
  index: 3,
  nameRu: 'Чертог Каменного Дөө',
  nameKy: 'Таш Дөө ордосу',
  bgColor: '#060910',
  fogColor: '#080c14',
  fogFar: 25.0,
  wallTint: '#555863',
  floorTint: '#43434a',
  wetStoneTint: '#363840',
  floorRadius: 14.5,
  domeRadius: 13.8,
  wallHeight: 8.6,
  hasCentralDais: true,
  sunSource: HALL3_SUN_SOURCE,
  spawn: { x: 1.0, z: 9.2, yaw: 0.32 },
  seal: HALL3_SEAL,
  gateWallIndex: 7,
  polygon: HALL3_POLYGON,
  walls: buildWalls(HALL3_POLYGON),
  pillars: HALL3_PILLARS,
  pools: [
    { x: -1.8, z: -5.8, rx: 1.9, rz: 1.3 },
    { x: 4.8, z: 0.4, rx: 1.6, rz: 2.0 },
    { x: -4.2, z: 6.2, rx: 1.5, rz: 1.2 },
  ],
  alcoves: [
    { x: 10.6, z: 2.6, rotY: 0 },
    { x: -10.2, z: 3.8, rotY: Math.PI },
    { x: 1.2, z: -10.2, rotY: -Math.PI / 2 },
  ],
  createMirrors: () =>
    buildMirrorChain(HALL3_SUN_SOURCE, HALL3_SEAL, [
      { id: 'm1', labelRu: 'Первое зеркало', labelKy: 'Биринчи күзгү', x: -1.2, z: 6.4, initOffset: 0.44 },
      { id: 'm2', labelRu: 'Второе зеркало', labelKy: 'Экинчи күзгү', x: -6.8, z: -0.6, initOffset: -0.50 },
      { id: 'm3', labelRu: 'Третье зеркало', labelKy: 'Үчүнчү күзгү', x: 4.8, z: -6.6, initOffset: 0.46 },
      { id: 'm4', labelRu: 'Четвёртое зеркало', labelKy: 'Төртүнчү күзгү', x: 6.2, z: 5.2, initOffset: -0.54 },
    ]),
  getOverviewCamera: (mirrorId) => {
    if (mirrorId === 'm2') {
      return {
        pos: { x: -2.4, y: 5.9, z: 3.2 },
        look: { x: -1.0, y: 1.5, z: -3.6 },
      };
    }
    if (mirrorId === 'm3') {
      return {
        pos: { x: 1.2, y: 5.9, z: -2.0 },
        look: { x: 5.5, y: 1.5, z: -0.5 },
      };
    }
    if (mirrorId === 'm4') {
      return {
        pos: { x: 8.6, y: 6.0, z: 6.8 },
        look: { x: 0.0, y: 1.45, z: 0.0 },
      };
    }
    return {
      pos: { x: 4.2, y: 5.7, z: 5.6 },
      look: { x: -3.8, y: 1.5, z: 2.9 },
    };
  },
};

export const HALLS: readonly CaveHallDef[] = [HALL_1, HALL_2, HALL_3];

function pointInPolygon(x: number, z: number, poly: ReadonlyArray<{ x: number; z: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pushOutOfSegment(
  px: number,
  pz: number,
  r: number,
  w: CaveWallSegment
): { x: number; z: number } {
  const vx = w.x2 - w.x1;
  const vz = w.z2 - w.z1;
  const lenSq = vx * vx + vz * vz || 1;
  const t = Math.max(0, Math.min(1, ((px - w.x1) * vx + (pz - w.z1) * vz) / lenSq));
  const cx = w.x1 + vx * t;
  const cz = w.z1 + vz * t;
  const dx = px - cx;
  const dz = pz - cz;
  const dSq = dx * dx + dz * dz;
  if (dSq >= r * r) return { x: px, z: pz };
  const d = Math.sqrt(dSq);
  if (d < 1e-5) {
    const cl = Math.hypot(-cx, -cz) || 1;
    return { x: cx + (-cx / cl) * r, z: cz + (-cz / cl) * r };
  }
  return { x: cx + (dx / d) * r, z: cz + (dz / d) * r };
}

function pushOutOfCircle(
  px: number,
  pz: number,
  playerR: number,
  cx: number,
  cz: number,
  obsR: number
): { x: number; z: number } {
  const minD = playerR + obsR;
  const dx = px - cx;
  const dz = pz - cz;
  const dSq = dx * dx + dz * dz;
  if (dSq >= minD * minD) return { x: px, z: pz };
  const d = Math.sqrt(dSq) || 1e-5;
  return { x: cx + (dx / d) * minD, z: cz + (dz / d) * minD };
}

export function resolveHallMove(
  hall: CaveHallDef,
  prevX: number,
  prevZ: number,
  dx: number,
  dz: number,
  mirrors: ReadonlyArray<MirrorConfig>,
  gateOpen = false
): { x: number; z: number } {
  let x = prevX + dx;
  let z = prevZ + dz;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < hall.walls.length; i++) {
      const w = hall.walls[i];
      if (gateOpen && i === hall.gateWallIndex) continue;
      const p = pushOutOfSegment(x, z, CAVE_PLAYER_RADIUS, w);
      x = p.x;
      z = p.z;
    }

    if (!gateOpen && !pointInPolygon(x, z, hall.polygon)) {
      x = prevX;
      z = prevZ;
    }

    for (const pil of hall.pillars) {
      const p = pushOutOfCircle(x, z, CAVE_PLAYER_RADIUS, pil.x, pil.z, pil.radius);
      x = p.x;
      z = p.z;
    }

    for (const m of mirrors) {
      const p = pushOutOfCircle(x, z, CAVE_PLAYER_RADIUS, m.x, m.z, CAVE_MIRROR_STAND_RADIUS);
      x = p.x;
      z = p.z;
    }
  }

  return { x, z };
}

export function resolveHall1Move(
  prevX: number,
  prevZ: number,
  dx: number,
  dz: number,
  mirrors: ReadonlyArray<MirrorConfig>,
  gateOpen = false
): { x: number; z: number } {
  return resolveHallMove(HALL_1, prevX, prevZ, dx, dz, mirrors, gateOpen);
}
