import {
  TASH_CELL,
  TASH_COLS,
  TASH_GRID,
  TASH_HEARTH_PALLET_POS,
  TASH_ROWS,
  gridToWorld,
  worldToGrid,
} from './tashRabatMap';

export type JezAiState = 'sleep' | 'patrol' | 'investigate' | 'chase' | 'peek' | 'returning_sleep';

export interface JezGridCoord {
  col: number;
  row: number;
}

export interface JezPerceptionInput {
  playerX: number;
  playerZ: number;
  playerCrouching: boolean;
  playerRunning: boolean;
  playerMoving: boolean;
  playerFlashlightOn: boolean;
  playerInPit: boolean;
  playerHidingSpotId: string | null;
  hidingSpotX?: number;
  hidingSpotZ?: number;
  noiseEvent?: { x: number; z: number; radius: number } | null;
  shardsFound: number;
  speedMultiplier: number;
  playerStealingBelt?: boolean;
}

export interface JezTickEvents {
  caughtPlayer: boolean;
  justSpotted: boolean;
  justSlept: boolean;
  justWoke: boolean;
  peekSpotId: string | null;
}

export interface JezAiStateData {
  x: number;
  z: number;
  yaw: number; // Mesh forward is +Z: yaw = atan2(dx, dz)
  state: JezAiState;
  stateTimer: number;
  patrolIndex: number;
  path: JezGridCoord[];
  targetX: number;
  targetZ: number;
  suspicion: number; // 0..1
  alertCooldown: number;
  nextSleepIn: number;
  peekSpotId: string | null;
  peekCheckDuration: number;
  heardPos: { x: number; z: number } | null;
}

// Strategic patrol waypoints covering main corridors, halls 13/14/15, galleries 17/24, and cell approaches
export const JEZ_PATROL_WAYPOINTS: readonly JezGridCoord[] = [
  { col: 17, row: 11 }, // Hall 15 hearth
  { col: 17, row: 19 }, // Central corridor mid
  { col: 17, row: 25 }, // First fork
  { col: 11, row: 24 }, // West cell corridor
  { col: 12, row: 17 }, // Hall 13
  { col: 4, row: 14 }, // Gallery 17 south
  { col: 4, row: 5 }, // Gallery 17 north
  { col: 17, row: 4 }, // North corridor
  { col: 30, row: 5 }, // Gallery 24 north
  { col: 30, row: 14 }, // Gallery 24 south
  { col: 25, row: 17 }, // Hall 14
  { col: 24, row: 24 }, // East cell corridor
  { col: 17, row: 28 }, // Near vestibule approach
];

/**
 * BFS pathfinding over TASH_GRID.
 * Respects low crouch doorways: when allowLowDoors=false (patrol/early game),
 * Jez routes cleanly through standing corridors and halls; when enraged/chasing
 * with shardsFound >= 2 she can slowly duck into low cell doorways!
 */
export function findGridPath(
  fromCol: number,
  fromRow: number,
  toCol: number,
  toRow: number,
  allowLowDoors: boolean
): JezGridCoord[] {
  const clampC = (c: number) => Math.max(0, Math.min(TASH_COLS - 1, c));
  const clampR = (r: number) => Math.max(0, Math.min(TASH_ROWS - 1, r));
  const sc = clampC(fromCol);
  const sr = clampR(fromRow);
  const tc = clampC(toCol);
  const tr = clampR(toRow);
  if (sc === tc && sr === tr) return [];

  const total = TASH_ROWS * TASH_COLS;
  const visited = new Uint8Array(total);
  const parent = new Int32Array(total).fill(-1);
  const qCol = new Int16Array(total);
  const qRow = new Int16Array(total);
  let head = 0;
  let tail = 0;

  const idx = (c: number, r: number) => r * TASH_COLS + c;
  visited[idx(sc, sr)] = 1;
  qCol[tail] = sc;
  qRow[tail] = sr;
  tail++;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let found = false;
  while (head < tail) {
    const c = qCol[head];
    const r = qRow[head];
    head++;
    if (c === tc && r === tr) {
      found = true;
      break;
    }
    for (const [dc, dr] of dirs) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nc >= TASH_COLS || nr < 0 || nr >= TASH_ROWS) continue;
      const nIdx = idx(nc, nr);
      if (visited[nIdx]) continue;
      const cell = TASH_GRID[nr][nc];
      if (!cell.walkable) continue;
      if (cell.lowDoorway && !allowLowDoors) continue;
      visited[nIdx] = 1;
      parent[nIdx] = idx(c, r);
      qCol[tail] = nc;
      qRow[tail] = nr;
      tail++;
    }
  }

  if (!found) return [];
  const path: JezGridCoord[] = [];
  let cur = idx(tc, tr);
  const startIdx = idx(sc, sr);
  while (cur !== -1 && cur !== startIdx) {
    path.push({ col: cur % TASH_COLS, row: Math.floor(cur / TASH_COLS) });
    cur = parent[cur];
  }
  path.reverse();
  return path;
}

/** Simple grid line-of-sight check between two world points (blocks sight through solid walls) */
export function hasLineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
  const dist = Math.hypot(bx - ax, bz - az);
  if (dist < 0.25) return true;
  const steps = Math.ceil(dist / (TASH_CELL * 0.32));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    const { col, row } = worldToGrid(x, z);
    if (row < 0 || row >= TASH_ROWS || col < 0 || col >= TASH_COLS) return false;
    if (!TASH_GRID[row][col].walkable) return false;
  }
  return true;
}

export function createInitialJezState(startSleeping = true): JezAiStateData {
  const startPos = startSleeping
    ? { x: TASH_HEARTH_PALLET_POS.x, z: TASH_HEARTH_PALLET_POS.z }
    : gridToWorld(17, 11);
  return {
    x: startPos.x,
    z: startPos.z,
    yaw: Math.PI * 0.24,
    state: startSleeping ? 'sleep' : 'patrol',
    stateTimer: startSleeping ? 48 : 0,
    patrolIndex: 2,
    path: [],
    targetX: startPos.x,
    targetZ: startPos.z,
    suspicion: 0,
    alertCooldown: 0,
    nextSleepIn: startSleeping ? 0 : 26,
    peekSpotId: null,
    peekCheckDuration: 0,
    heardPos: null,
  };
}

export function stepJezAI(
  jez: JezAiStateData,
  input: JezPerceptionInput,
  dt: number
): JezTickEvents {
  const events: JezTickEvents = {
    caughtPlayer: false,
    justSpotted: false,
    justSlept: false,
    justWoke: false,
    peekSpotId: null,
  };

  if (jez.alertCooldown > 0) jez.alertCooldown = Math.max(0, jez.alertCooldown - dt);

  const distToPlayer = Math.hypot(input.playerX - jez.x, input.playerZ - jez.z);
  const canDuckLow =
    jez.state === 'chase' || jez.state === 'investigate' || input.shardsFound >= 2;
  const los = !input.playerInPit && hasLineOfSight(jez.x, jez.z, input.playerX, input.playerZ);

  // Vision range depends strongly on flashlight and crouching
  const sightRange = input.playerHidingSpotId
    ? 0
    : input.playerFlashlightOn
      ? 11.2
      : input.playerCrouching
        ? 4.0
        : 6.2;

  const seesPlayer = los && !input.playerInPit && !input.playerHidingSpotId && distToPlayer <= sightRange;

  // Hearing sensitivity
  const footstepHearRadius = input.playerInPit
    ? 0
    : input.playerRunning
      ? 13.5
      : input.playerMoving
        ? input.playerCrouching
          ? 1.9
          : 6.8
        : 0;
  const hearsFootstep = footstepHearRadius > 0 && distToPlayer <= footstepHearRadius;
  const hearsNoiseEvent =
    Boolean(input.noiseEvent) &&
    Math.hypot(input.noiseEvent!.x - jez.x, input.noiseEvent!.z - jez.z) <= input.noiseEvent!.radius;

  const setPathToWorld = (tx: number, tz: number, allowLow: boolean) => {
    const f = worldToGrid(jez.x, jez.z);
    const t = worldToGrid(tx, tz);
    jez.path = findGridPath(f.col, f.row, t.col, t.row, allowLow);
    jez.targetX = tx;
    jez.targetZ = tz;
  };

  // ---- SLEEPING AT HEARTH (Hall 15) ----
  if (jez.state === 'sleep') {
    // Give the player a fair window when quietly holding E to slip the shard off her belt
    if (!input.playerStealingBelt) {
      jez.stateTimer -= dt;
    }
    // Running near her, loud noise, or walking carelessly right onto her (when not stealing) wakes her up!
    const disturbed =
      (input.playerRunning && distToPlayer < 8.5) ||
      (!input.playerCrouching && !input.playerStealingBelt && input.playerMoving && distToPlayer < 1.8) ||
      hearsNoiseEvent;
    if (disturbed || jez.stateTimer <= 0) {
      jez.state = disturbed ? 'investigate' : 'patrol';
      jez.nextSleepIn = 26;
      jez.stateTimer = disturbed ? 6.5 : 0;
      events.justWoke = true;
      if (disturbed) {
        setPathToWorld(input.playerX, input.playerZ, true);
      } else {
        const wp = JEZ_PATROL_WAYPOINTS[jez.patrolIndex % JEZ_PATROL_WAYPOINTS.length];
        const w = gridToWorld(wp.col, wp.row);
        setPathToWorld(w.x, w.z, false);
      }
    }
    return events;
  }

  // ---- PEEKING INTO A HIDING SPOT ----
  if (jez.state === 'peek') {
    jez.stateTimer -= dt;
    events.peekSpotId = jez.peekSpotId;
    if (jez.peekSpotId && input.hidingSpotX !== undefined && input.hidingSpotZ !== undefined) {
      jez.yaw = Math.atan2(input.hidingSpotX - jez.x, input.hidingSpotZ - jez.z);
    }
    // Caught if player leaves flashlight blazing inside wardrobe while she peeks!
    if (input.playerHidingSpotId === jez.peekSpotId && input.playerFlashlightOn && jez.stateTimer < jez.peekCheckDuration * 0.65) {
      events.caughtPlayer = true;
      return events;
    }
    if (jez.stateTimer <= 0) {
      jez.peekSpotId = null;
      jez.state = 'patrol';
      jez.suspicion = 0.15;
      const wp = JEZ_PATROL_WAYPOINTS[jez.patrolIndex % JEZ_PATROL_WAYPOINTS.length];
      const w = gridToWorld(wp.col, wp.row);
      setPathToWorld(w.x, w.z, false);
    }
    return events;
  }

  // ---- SPOTTED / HEARING TRANSITIONS ----
  if (seesPlayer && !input.playerHidingSpotId) {
    if (jez.state !== 'chase') {
      events.justSpotted = true;
    }
    jez.state = 'chase';
    jez.suspicion = 1.0;
    jez.stateTimer = 7.5;
    jez.heardPos = { x: input.playerX, z: input.playerZ };
  } else if (hearsNoiseEvent && input.noiseEvent) {
    if (jez.state !== 'chase') {
      jez.state = 'investigate';
      jez.stateTimer = 6.5;
      jez.suspicion = Math.max(jez.suspicion, 0.72);
      setPathToWorld(input.noiseEvent.x, input.noiseEvent.z, canDuckLow);
    }
  } else if (hearsFootstep && jez.state !== 'chase') {
    jez.state = 'investigate';
    jez.stateTimer = 5.5;
    jez.suspicion = Math.max(jez.suspicion, 0.58);
    jez.heardPos = { x: input.playerX, z: input.playerZ };
    setPathToWorld(input.playerX, input.playerZ, canDuckLow);
  }

  // If chasing and player slips into a hiding wardrobe inside a cell, investigate & peek into it!
  if (jez.state === 'chase' && input.playerHidingSpotId && input.hidingSpotX !== undefined && input.hidingSpotZ !== undefined) {
    const dHide = Math.hypot(input.hidingSpotX - jez.x, input.hidingSpotZ - jez.z);
    if (dHide < 1.85) {
      jez.state = 'peek';
      jez.peekSpotId = input.playerHidingSpotId;
      jez.peekCheckDuration = 3.2;
      jez.stateTimer = 3.2;
      events.peekSpotId = jez.peekSpotId;
      return events;
    }
  }

  // Catch player if too close outside pit & not hidden
  if (!input.playerInPit && !input.playerHidingSpotId && distToPlayer < 0.96 && los) {
    events.caughtPlayer = true;
    return events;
  }

  // ---- PERIODIC SLEEP AT HEARTH ----
  if (jez.state === 'patrol') {
    jez.nextSleepIn -= dt;
    if (jez.nextSleepIn <= 0) {
      jez.state = 'returning_sleep';
      setPathToWorld(TASH_HEARTH_PALLET_POS.x, TASH_HEARTH_PALLET_POS.z, false);
    }
  }

  // ---- PATH FOLLOWING & STATE SPEED ----
  const baseSpeed =
    jez.state === 'chase'
      ? 2.68
      : jez.state === 'investigate'
        ? 1.92
        : 1.48;
  const moveSpeed = baseSpeed * input.speedMultiplier;

  if (jez.state === 'chase') {
    jez.stateTimer -= dt;
    if (!seesPlayer && jez.stateTimer <= 0) {
      jez.state = 'investigate';
      jez.stateTimer = 4.0;
    }
    if (jez.path.length === 0 || (seesPlayer && Math.random() < dt * 3.5)) {
      setPathToWorld(
        seesPlayer ? input.playerX : jez.heardPos?.x ?? input.playerX,
        seesPlayer ? input.playerZ : jez.heardPos?.z ?? input.playerZ,
        canDuckLow
      );
    }
  } else if (jez.state === 'investigate') {
    jez.stateTimer -= dt;
    jez.suspicion = Math.max(0, jez.suspicion - dt * 0.14);
    if (jez.path.length === 0 || jez.stateTimer <= 0) {
      jez.state = 'patrol';
      const wp = JEZ_PATROL_WAYPOINTS[jez.patrolIndex % JEZ_PATROL_WAYPOINTS.length];
      const w = gridToWorld(wp.col, wp.row);
      setPathToWorld(w.x, w.z, false);
    }
  } else if (jez.state === 'patrol') {
    jez.suspicion = Math.max(0, jez.suspicion - dt * 0.18);
    if (jez.path.length === 0) {
      jez.patrolIndex = (jez.patrolIndex + 1) % JEZ_PATROL_WAYPOINTS.length;
      const wp = JEZ_PATROL_WAYPOINTS[jez.patrolIndex];
      const w = gridToWorld(wp.col, wp.row);
      setPathToWorld(w.x, w.z, false);
    }
  } else if (jez.state === 'returning_sleep') {
    const distPallet = Math.hypot(TASH_HEARTH_PALLET_POS.x - jez.x, TASH_HEARTH_PALLET_POS.z - jez.z);
    if (distPallet < 0.72) {
      jez.x = TASH_HEARTH_PALLET_POS.x;
      jez.z = TASH_HEARTH_PALLET_POS.z;
      jez.yaw = Math.PI * 0.24;
      jez.state = 'sleep';
      jez.stateTimer = 34;
      jez.path = [];
      events.justSlept = true;
      return events;
    }
    if (jez.path.length === 0) {
      setPathToWorld(TASH_HEARTH_PALLET_POS.x, TASH_HEARTH_PALLET_POS.z, false);
    }
  }

  // Advance smoothly along next grid node
  if (jez.path.length > 0) {
    const nextNode = jez.path[0];
    const target = gridToWorld(nextNode.col, nextNode.row);
    const dx = target.x - jez.x;
    const dz = target.z - jez.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.18) {
      jez.path.shift();
    } else {
      const step = Math.min(d, moveSpeed * dt);
      jez.x += (dx / d) * step;
      jez.z += (dz / d) * step;
      const desiredYaw = Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(desiredYaw - jez.yaw), Math.cos(desiredYaw - jez.yaw));
      jez.yaw += diff * Math.min(1, dt * 7.5);
    }
  }

  return events;
}
