import {
  UNIFIED_COLS,
  UNIFIED_CRYSTAL,
  UNIFIED_ROWS,
  gridToWorld,
  isWalkableTile,
  worldToGrid,
} from './sulaimanUnifiedMap';
import { MirrorConfig } from './sunBeamOptics';

export type DooBehaviorState =
  | 'patrol'
  | 'investigate'
  | 'chase'
  | 'sabotage'
  | 'petrifying'
  | 'petrified';

export interface NoiseEvent {
  x: number;
  z: number;
  /** Loudness radius in world meters (footstep ~5m, run ~15m, rock ~22m, creak ~10-26m) */
  radius: number;
  kind: 'step' | 'run' | 'rock' | 'creak' | 'candle';
  mirrorId?: string;
}

export interface DooState {
  x: number;
  z: number;
  yaw: number;
  state: DooBehaviorState;
  patrolIndex: number;
  path: Array<{ col: number; row: number }>;
  pathCooldown: number;
  targetX: number;
  targetZ: number;
  targetMirrorId: string | null;
  alertness: number; // 0..1
  investigateTimer: number;
  sabotageTimer: number;
  stepAccum: number;
  breathCooldown: number;
  petrifyProgress: number; // 0..1
  eyeOpen: number; // 0..1
  armReach: number; // 0..1
  roarFlash: number; // 0..1
}

export interface DooTickInput {
  dt: number;
  playerX: number;
  playerZ: number;
  playerCrouching: boolean;
  candleOn: boolean;
  mirrors: ReadonlyArray<MirrorConfig>;
  crystalFiring: boolean;
  /** 0..1 current sun visibility after clouds */
  sunStrength: number;
}

export interface DooTickOutput {
  caughtPlayer: boolean;
  extinguishCandle: boolean;
  sabotagedMirrorId: string | null;
  sabotageDeltaYaw: number;
  stepPlayed: boolean;
  breathPlayed: boolean;
  roarPlayed: boolean;
  inPit: boolean;
  distToPlayer: number;
  petrifiedJustNow: boolean;
}

export const DOO_PIT_RADIUS = 3.55;
export const DOO_CATCH_DIST = 1.38;
export const DOO_BREATH_DIST = 4.15;
export const DOO_PETRIFY_TIME = 2.15;

// Patrol waypoints looping through major interconnected cavern wings
const PATROL_TILES: ReadonlyArray<{ col: number; row: number }> = [
  { col: 12, row: 12 }, // Central pit arena
  { col: 5, row: 11 },  // West cage hall
  { col: 12, row: 20 }, // South campfire hub
  { col: 19, row: 16 }, // East corridor
  { col: 15, row: 2 },  // North hoard hall
  { col: 19, row: 21 }, // SE sleeping hall
  { col: 4, row: 21 },  // SW corner
];

// Very tight inner lair doorway — Döö is too bulky to pass through (he can swipe near threshold!)
function isDooWalkable(col: number, row: number): boolean {
  if (!isWalkableTile(col, row)) return false;
  // Inner lair nook (col 8..11, row 5..7) serves as a narrow hideout
  if (col >= 8 && col <= 11 && row >= 5 && row <= 7) return false;
  // NW wooden stair landing narrow niche
  if (col >= 1 && col <= 4 && row >= 5 && row <= 7) return false;
  return true;
}

export function createDooState(): DooState {
  // Starts patrolling the far North-East side of the cave so the player has a tense opening moment
  const start = gridToWorld(12, 12);
  return {
    x: start.x,
    z: start.z,
    yaw: Math.PI,
    state: 'patrol',
    patrolIndex: 1,
    path: [],
    pathCooldown: 0,
    targetX: start.x,
    targetZ: start.z,
    targetMirrorId: null,
    alertness: 0,
    investigateTimer: 0,
    sabotageTimer: 0,
    stepAccum: 0,
    breathCooldown: 0,
    petrifyProgress: 0,
    eyeOpen: 1,
    armReach: 0,
    roarFlash: 0,
  };
}

/** BFS shortest path over walkable cave tiles for Döö (never clips through walls) */
export function findDooPath(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number
): Array<{ col: number; row: number }> {
  const start = worldToGrid(fromX, fromZ);
  let goal = worldToGrid(toX, toZ);

  if (!isDooWalkable(goal.col, goal.row)) {
    // Snap goal to nearest Doo-accessible tile (e.g. doorway outside narrow lair)
    let bestD = Infinity;
    let snapped = start;
    for (let dr = -4; dr <= 4; dr++) {
      for (let dc = -4; dc <= 4; dc++) {
        const nc = goal.col + dc;
        const nr = goal.row + dr;
        if (!isDooWalkable(nc, nr)) continue;
        const d = dc * dc + dr * dr;
        if (d < bestD) {
          bestD = d;
          snapped = { col: nc, row: nr };
        }
      }
    }
    goal = snapped;
  }

  const sc = Math.max(0, Math.min(UNIFIED_COLS - 1, start.col));
  const sr = Math.max(0, Math.min(UNIFIED_ROWS - 1, start.row));
  if (sc === goal.col && sr === goal.row) return [];

  const total = UNIFIED_COLS * UNIFIED_ROWS;
  const visited = new Uint8Array(total);
  const parent = new Int32Array(total).fill(-1);
  const queue: number[] = [];

  const sIdx = sr * UNIFIED_COLS + sc;
  const gIdx = goal.row * UNIFIED_COLS + goal.col;
  visited[sIdx] = 1;
  queue.push(sIdx);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let found = false;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur === gIdx) {
      found = true;
      break;
    }
    const cr = Math.floor(cur / UNIFIED_COLS);
    const cc = cur % UNIFIED_COLS;
    for (const [dc, dr] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= UNIFIED_COLS || nr < 0 || nr >= UNIFIED_ROWS) continue;
      if (!isDooWalkable(nc, nr)) continue;
      const nIdx = nr * UNIFIED_COLS + nc;
      if (visited[nIdx]) continue;
      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue.push(nIdx);
    }
  }

  if (!found) return [];

  const rev: Array<{ col: number; row: number }> = [];
  let trace = gIdx;
  while (trace !== -1 && trace !== sIdx) {
    rev.push({
      col: trace % UNIFIED_COLS,
      row: Math.floor(trace / UNIFIED_COLS),
    });
    trace = parent[trace];
  }
  rev.reverse();
  return rev;
}

/** Feed a sound event into Döö's sharp hearing */
export function notifyDooNoise(doo: DooState, noise: NoiseEvent): boolean {
  if (doo.state === 'petrified' || doo.state === 'petrifying') return false;
  const dist = Math.hypot(noise.x - doo.x, noise.z - doo.z);
  if (dist > noise.radius) return false;

  // Rock distraction ALWAYS pulls attention strongly even if investigating player steps
  const weight =
    noise.kind === 'rock'
      ? 1.0
      : noise.kind === 'creak'
        ? 0.92
        : noise.kind === 'run'
          ? 0.85
          : 0.45;
  const hearingStrength = Math.max(0, 1 - dist / noise.radius) * weight;

  // Don't let soft footsteps overwrite a fresh rock clatter across the hall
  if (doo.state === 'investigate' && noise.kind === 'step' && doo.investigateTimer > 1.8) {
    return false;
  }

  doo.targetX = noise.x;
  doo.targetZ = noise.z;
  doo.targetMirrorId = noise.kind === 'creak' ? noise.mirrorId ?? null : null;
  doo.alertness = Math.min(1, Math.max(doo.alertness, 0.35 + hearingStrength * 0.65));
  doo.investigateTimer = noise.kind === 'rock' ? 5.2 : noise.kind === 'creak' ? 4.8 : 3.2;
  doo.state = noise.kind === 'run' && dist < 7.5 ? 'chase' : 'investigate';
  doo.path = findDooPath(doo.x, doo.z, doo.targetX, doo.targetZ);
  doo.pathCooldown = 0.55;
  if (hearingStrength > 0.42 && noise.kind !== 'step') {
    doo.roarFlash = 1;
  }
  return true;
}

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function stepDooAI(doo: DooState, input: DooTickInput): DooTickOutput {
  const out: DooTickOutput = {
    caughtPlayer: false,
    extinguishCandle: false,
    sabotagedMirrorId: null,
    sabotageDeltaYaw: 0,
    stepPlayed: false,
    breathPlayed: false,
    roarPlayed: false,
    inPit: false,
    distToPlayer: Math.hypot(input.playerX - doo.x, input.playerZ - doo.z),
    petrifiedJustNow: false,
  };

  const dt = input.dt;
  doo.roarFlash = Math.max(0, doo.roarFlash - dt * 1.4);
  doo.breathCooldown = Math.max(0, doo.breathCooldown - dt);
  doo.pathCooldown = Math.max(0, doo.pathCooldown - dt);

  const distPit = Math.hypot(doo.x - UNIFIED_CRYSTAL.x, doo.z - UNIFIED_CRYSTAL.z);
  out.inPit = distPit <= DOO_PIT_RADIUS;

  // Already turned to solid rock forever
  if (doo.state === 'petrified') {
    doo.petrifyProgress = 1;
    doo.eyeOpen = 0;
    doo.armReach = 0;
    return out;
  }

  // Sunbeam blasting straight down from the overhead crystal onto Döö inside the pit!
  const beamPetrifying = out.inPit && input.crystalFiring && input.sunStrength > 0.45;
  if (beamPetrifying) {
    if (doo.state !== 'petrifying') {
      doo.state = 'petrifying';
      out.roarPlayed = true;
    }
    doo.petrifyProgress = Math.min(1, doo.petrifyProgress + dt / DOO_PETRIFY_TIME);
    doo.eyeOpen = Math.max(0, 1 - doo.petrifyProgress * 1.2);
    doo.armReach = Math.sin(doo.petrifyProgress * Math.PI) * 0.8;
    if (doo.petrifyProgress >= 1) {
      doo.state = 'petrified';
      out.petrifiedJustNow = true;
    }
    return out;
  } else if (doo.state === 'petrifying') {
    // Beam cut off (cloud or mirror turned away) before fully petrified — Döö breaks free!
    doo.state = 'chase';
    doo.targetX = input.playerX;
    doo.targetZ = input.playerZ;
    doo.petrifyProgress = Math.max(0, doo.petrifyProgress - dt * 0.45);
  } else {
    doo.petrifyProgress = Math.max(0, doo.petrifyProgress - dt * 0.25);
  }

  // Nearly blind vision check: only detects very close lit player right in front of his eye
  const dxP = input.playerX - doo.x;
  const dzP = input.playerZ - doo.z;
  const distP = out.distToPlayer;
  const angleToPlayer = Math.atan2(dxP, dzP);
  const yawDiff = Math.abs(wrapAngle(angleToPlayer - doo.yaw));
  const visionRange = input.candleOn ? 3.1 : input.playerCrouching ? 1.15 : 1.75;
  const seesPlayer = distP < visionRange && (yawDiff < 0.9 || distP < 1.35);

  if (seesPlayer) {
    if (doo.state !== 'chase') {
      out.roarPlayed = true;
      doo.roarFlash = 1;
    }
    doo.state = 'chase';
    doo.targetX = input.playerX;
    doo.targetZ = input.playerZ;
    doo.alertness = 1;
    doo.investigateTimer = 3.8;
    if (doo.pathCooldown <= 0) {
      doo.path = findDooPath(doo.x, doo.z, input.playerX, input.playerZ);
      doo.pathCooldown = 0.45;
    }
  }

  // Heavy breath snuffs out player's candle when Döö approaches close!
  if (distP < DOO_BREATH_DIST && doo.breathCooldown <= 0) {
    doo.breathCooldown = 4.2;
    out.breathPlayed = true;
    if (input.candleOn) {
      out.extinguishCandle = true;
    }
  }

  // Check if player is hugging inside a narrow hideout just past Döö's reach
  const pGrid = worldToGrid(input.playerX, input.playerZ);
  const playerInNarrowHideout = !isDooWalkable(pGrid.col, pGrid.row);
  if (distP < DOO_CATCH_DIST && !playerInNarrowHideout) {
    out.caughtPlayer = true;
  } else if (distP < 2.25 && playerInNarrowHideout) {
    // Reaches long arm into doorway threshold!
    doo.armReach = Math.min(1, doo.armReach + dt * 3.8);
    if (distP < 1.45) out.caughtPlayer = true;
  } else {
    doo.armReach = Math.max(0, doo.armReach - dt * 2.5);
  }

  // Mirror sabotage state: heavy fist slams the mirror off-angle!
  if (doo.state === 'sabotage') {
    doo.sabotageTimer -= dt;
    doo.armReach = Math.min(1, doo.armReach + dt * 4.0);
    if (doo.sabotageTimer <= 0) {
      if (doo.targetMirrorId) {
        out.sabotagedMirrorId = doo.targetMirrorId;
        out.sabotageDeltaYaw = Math.sin(doo.x * 3.7 + doo.z * 2.3) >= 0 ? 0.56 : -0.56;
        out.roarPlayed = true;
      }
      doo.targetMirrorId = null;
      doo.state = 'patrol';
      doo.path = [];
    }
    return out;
  }

  // Choose destination & movement speed by state
  let speed = 1.65;
  if (doo.state === 'chase') {
    speed = 3.05;
    doo.investigateTimer -= dt;
    if (doo.investigateTimer <= 0 && !seesPlayer) {
      doo.state = 'patrol';
      doo.alertness = 0.25;
      doo.path = [];
    }
  } else if (doo.state === 'investigate') {
    speed = 2.55;
    doo.investigateTimer -= dt;
    const dTgt = Math.hypot(doo.targetX - doo.x, doo.targetZ - doo.z);

    // If investigating a creaking mirror and close enough, knock it out of alignment!
    if (doo.targetMirrorId) {
      const m = input.mirrors.find((mr) => mr.id === doo.targetMirrorId);
      if (m && Math.hypot(m.x - doo.x, m.z - doo.z) < 2.25) {
        doo.state = 'sabotage';
        doo.sabotageTimer = 0.75;
        doo.yaw = Math.atan2(m.x - doo.x, m.z - doo.z);
        return out;
      }
    }

    if (dTgt < 1.2 || doo.investigateTimer <= 0) {
      doo.state = 'patrol';
      doo.path = [];
      doo.alertness = Math.max(0.1, doo.alertness - 0.3);
    }
  } else {
    // Patrol calmly between cavern wings
    doo.alertness = Math.max(0, doo.alertness - dt * 0.15);
    if (doo.path.length === 0) {
      const wp = PATROL_TILES[doo.patrolIndex % PATROL_TILES.length];
      doo.patrolIndex = (doo.patrolIndex + 1) % PATROL_TILES.length;
      const wpW = gridToWorld(wp.col, wp.row);
      doo.targetX = wpW.x;
      doo.targetZ = wpW.z;
      doo.path = findDooPath(doo.x, doo.z, wpW.x, wpW.z);
    }
  }

  // Follow BFS path smoothly
  let moveX = 0;
  let moveZ = 0;
  if (doo.path.length > 0) {
    const nextNode = doo.path[0];
    const nw = gridToWorld(nextNode.col, nextNode.row);
    const dx = nw.x - doo.x;
    const dz = nw.z - doo.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.42) {
      doo.path.shift();
    } else {
      moveX = dx / dist;
      moveZ = dz / dist;
    }
  } else {
    const dx = doo.targetX - doo.x;
    const dz = doo.targetZ - doo.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.65) {
      moveX = dx / dist;
      moveZ = dz / dist;
    }
  }

  if (moveX !== 0 || moveZ !== 0) {
    const nx = doo.x + moveX * speed * dt;
    const nz = doo.z + moveZ * speed * dt;
    const ng = worldToGrid(nx, nz);
    if (isDooWalkable(ng.col, ng.row)) {
      doo.x = nx;
      doo.z = nz;
      doo.stepAccum += speed * dt;
      if (doo.stepAccum >= 1.95) {
        doo.stepAccum = 0;
        out.stepPlayed = true;
      }
    } else {
      doo.path = [];
    }

    const desiredYaw = Math.atan2(moveX, moveZ);
    const diff = wrapAngle(desiredYaw - doo.yaw);
    doo.yaw += diff * Math.min(1, dt * 4.2);
  }

  // Secondary check: if patrolling right past an aligned mirror, occasionally smash it off-angle!
  if (doo.state === 'patrol' && doo.sabotageTimer <= 0 && !doo.targetMirrorId) {
    for (const m of input.mirrors) {
      const offIdeal = Math.abs(wrapAngle(m.yaw - m.idealYaw));
      if (offIdeal < 0.14 && Math.hypot(m.x - doo.x, m.z - doo.z) < 2.0) {
        doo.targetMirrorId = m.id;
        doo.state = 'sabotage';
        doo.sabotageTimer = 0.85;
        doo.yaw = Math.atan2(m.x - doo.x, m.z - doo.z);
        break;
      }
    }
  }

  return out;
}
