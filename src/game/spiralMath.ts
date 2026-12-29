export const R_INNER = 1.45;
export const R_OUTER = 4.25;
export const PLAYER_RADIUS = 0.38;

// 18-floor monumental spiral minaret (15–20 tiers for a tense 10–15+ minute stealth descent)
export const TIERS = 18;
export const STEPS_PER_TIER = 24;
export const TOTAL_STEPS = TIERS * STEPS_PER_TIER; // 432 stone steps
export const TIER_HEIGHT = 4.2;
export const MAX_U = TIERS * Math.PI * 2; // 36π
export const TOTAL_HEIGHT = TIERS * TIER_HEIGHT; // 75.6m

export const NICHE_U_HALF = 0.21; // Narrower crevices (~1.35m inner doorway) for tense hiding
export const NICHE_OUTER_R = 5.7;
export const NICHE_TALL_HEIGHT = 2.42;
export const NICHE_LOW_HEIGHT = 1.44; // Low lintel — must crouch (Ctrl/C) to enter!

export const START_U = MAX_U - 0.14;
export const START_RADIUS = 2.85;

// 2 hiding crevices (щели) per floor with clean non-overlapping brick spacing!
// First crevice sits right ahead in sight on Floor 18 (~5m from spawn).
export const NICHES: readonly number[] = (() => {
  const list: number[] = [START_U - Math.PI * 0.56];
  for (let tier = TIERS; tier >= 1; tier--) {
    const floorBase = (tier - 1) * Math.PI * 2;
    const jitter = (tier * 0.23) % 0.28;
    const candidates = [
      floorBase + (1.05 + jitter) * Math.PI,
      floorBase + (0.2 + jitter * 0.6) * Math.PI,
    ];
    for (const c of candidates) {
      if (c <= 0.9 || c >= MAX_U - 0.5) continue;
      if (list.every((existing) => Math.abs(existing - c) >= 1.35)) {
        list.push(c);
      }
    }
  }
  return list.sort((a, b) => a - b);
})();

export const FIRST_NICHE_U = NICHES[NICHES.length - 1];

// Alternate tall narrow crevices and low crouch-required crevices starting from the top floor.
// Topmost niche (FIRST_NICHE_U) stays tall & narrow; every second crevice going down is low (1.44m).
export function isLowNicheIndex(index: number): boolean {
  if (index < 0 || index >= NICHES.length) return false;
  return (NICHES.length - 1 - index) % 2 === 1;
}

export function isLowNicheU(u: number): boolean {
  const idx = NICHES.indexOf(u);
  return isLowNicheIndex(idx);
}

// Creaking rotten timber plank sections that alert Albasty if you don't crouch
export const ROTTEN_STEP_US: readonly number[] = [
  Math.PI * 33.1,
  Math.PI * 29.4,
  Math.PI * 24.8,
  Math.PI * 20.6,
  Math.PI * 16.2,
  Math.PI * 12.1,
  Math.PI * 7.8,
  Math.PI * 3.5,
];
export const ROTTEN_U_HALF = 0.26;

// Two moonlight arrow-slit windows per floor — guaranteed NEVER to spawn inside a hiding crevice opening!
export const SLIT_WINDOWS: readonly number[] = (() => {
  const slits: number[] = [];
  for (let i = 0; i < TIERS * 2; i++) {
    const floorIndex = Math.floor(i / 2);
    const sub = i % 2 === 0 ? 0.55 : 1.52;
    let candidate = Math.min(MAX_U - 0.3, floorIndex * Math.PI * 2 + sub * Math.PI);
    // Keep strictly clear of every hiding niche doorway (same vertical floor band & angular width)
    const overlapsNiche = NICHES.some((nu) => Math.abs(nu - candidate) < NICHE_U_HALF + 0.55);
    if (overlapsNiche) {
      candidate += 0.62;
    }
    if (
      candidate > 0.75 &&
      candidate < MAX_U - 0.25 &&
      NICHES.every((nu) => Math.abs(nu - candidate) >= NICHE_U_HALF + 0.35)
    ) {
      slits.push(candidate);
    }
  }
  return slits;
})();

// Spare batteries tucked along the 18-floor descent
export const BATTERY_PICKUP_US: readonly number[] = [
  Math.PI * 30.2,
  Math.PI * 24.1,
  Math.PI * 18.4,
  Math.PI * 12.5,
  Math.PI * 6.3,
];

export const EXIT_U_THRESHOLD = 0.34;
export const EXIT_OUTER_R = 7.4;

// Grounded stealth pacing — Albasty is faster than player sprint (3.85 m/s) so hiding in crevices is mandatory!
export const SPIRAL_CROUCH_SPEED = 1.25;
export const SPIRAL_WALK_SPEED = 2.35;
export const SPIRAL_RUN_SPEED = 3.85;

export function wrapDeltaAngle(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function floorHeightAtU(u: number): number {
  const clamped = Math.max(0, Math.min(MAX_U, u));
  return (clamped / (Math.PI * 2)) * TIER_HEIGHT;
}

export function tierAtU(u: number): number {
  if (u <= 0.45) return 0; // Exit floor
  return Math.min(TIERS, Math.max(1, Math.ceil(u / (Math.PI * 2))));
}

export function pointOnSpiral(u: number, radius: number): { x: number; y: number; z: number } {
  return {
    x: Math.cos(u) * radius,
    y: floorHeightAtU(u),
    z: Math.sin(u) * radius,
  };
}

export function getMatchingNicheU(u: number, halfWidth = NICHE_U_HALF): number | null {
  for (let i = 0; i < NICHES.length; i++) {
    const nu = NICHES[i];
    if (Math.abs(u - nu) <= halfWidth) return nu;
  }
  return null;
}

export function getOuterWallRadiusAtU(u: number): number {
  if (getMatchingNicheU(u, NICHE_U_HALF) !== null) {
    return NICHE_OUTER_R;
  }
  if (u <= EXIT_U_THRESHOLD && u >= -0.32) {
    return EXIT_OUTER_R;
  }
  return R_OUTER;
}

// Inner threshold so stepping inside the narrow crevice frame reliably hides you!
export function isInsideNiche(u: number, radius: number): boolean {
  return getMatchingNicheU(u, NICHE_U_HALF + 0.06) !== null && radius >= R_OUTER - 0.3;
}

export function isAtExit(u: number, radius: number): boolean {
  return u <= EXIT_U_THRESHOLD && radius >= R_OUTER + 1.05;
}

export function isNearRottenStep(u: number): boolean {
  return ROTTEN_STEP_US.some((ru) => Math.abs(u - ru) <= ROTTEN_U_HALF);
}

export interface SpiralPlayerState {
  x: number;
  z: number;
  u: number;
  y: number;
  inNiche: boolean;
  inLowNiche: boolean;
  blockedByLowLintel: boolean;
  reachedExit: boolean;
  onRottenStep: boolean;
}

export function moveOnSpiral(
  prev: { x: number; z: number; u: number },
  dx: number,
  dz: number,
  crouching = false
): SpiralPlayerState {
  let nx = prev.x + dx;
  let nz = prev.z + dz;

  const prevAngle = Math.atan2(prev.z, prev.x);
  let newAngle = Math.atan2(nz, nx);
  let dTheta = wrapDeltaAngle(prevAngle, newAngle);
  let nextU = prev.u + dTheta;

  if (nextU > MAX_U + 0.12) {
    nextU = MAX_U + 0.12;
    const clampedR = Math.max(
      R_INNER + PLAYER_RADIUS,
      Math.min(Math.hypot(nx, nz), R_OUTER - PLAYER_RADIUS)
    );
    nx = Math.cos(nextU) * clampedR;
    nz = Math.sin(nextU) * clampedR;
  }

  if (nextU < -0.22) {
    nextU = -0.22;
    const clampedR = Math.max(
      R_INNER + PLAYER_RADIUS,
      Math.min(Math.hypot(nx, nz), EXIT_OUTER_R - PLAYER_RADIUS)
    );
    nx = Math.cos(nextU) * clampedR;
    nz = Math.sin(nextU) * clampedR;
  }

  let r = Math.hypot(nx, nz);
  const minR = R_INNER + PLAYER_RADIUS;
  const stairOuterMaxR = R_OUTER - PLAYER_RADIUS;
  const prevR = Math.hypot(prev.x, prev.z);
  const prevNiche = getMatchingNicheU(prev.u, NICHE_U_HALF + 0.08);
  const startedInsideNiche = prevR > stairOuterMaxR + 0.02 && prevNiche !== null;
  let blockedByLowLintel = false;

  if (startedInsideNiche) {
    // Clamp angular motion strictly between the crevice's left and right side walls
    // so moving sideways hits solid brick instead of teleporting back onto the stairs!
    const safeR = Math.max(minR, Math.min(r, NICHE_OUTER_R - PLAYER_RADIUS));
    const innerHalfU = Math.max(0.04, NICHE_U_HALF - PLAYER_RADIUS / Math.max(R_OUTER, safeR));
    nextU = Math.max(prevNiche - innerHalfU, Math.min(prevNiche + innerHalfU, nextU));
    r = safeR;
    nx = Math.cos(nextU) * r;
    nz = Math.sin(nextU) * r;
  } else {
    const matchedNiche = getMatchingNicheU(nextU, NICHE_U_HALF);
    const inExitBand = nextU <= EXIT_U_THRESHOLD && nextU >= -0.32;

    if (r < minR) {
      if (r < 1e-5) {
        nx = Math.cos(nextU) * minR;
        nz = Math.sin(nextU) * minR;
      } else {
        const s = minR / r;
        nx *= s;
        nz *= s;
      }
      r = minR;
    } else if (r > stairOuterMaxR) {
      if (inExitBand) {
        const exitMaxR = EXIT_OUTER_R - PLAYER_RADIUS;
        if (r > exitMaxR) {
          const s = exitMaxR / r;
          nx *= s;
          nz *= s;
          r = exitMaxR;
        }
      } else if (matchedNiche !== null) {
        const isLow = isLowNicheU(matchedNiche);
        if (isLow && !crouching) {
          // Low lintel stops a standing player until they crouch!
          const s = stairOuterMaxR / r;
          nx *= s;
          nz *= s;
          r = stairOuterMaxR;
          blockedByLowLintel = true;
        } else {
          // Allowed inside crevice: also clamp angular position to fit cleanly inside side walls
          const nicheMaxR = NICHE_OUTER_R - PLAYER_RADIUS;
          r = Math.min(r, nicheMaxR);
          const innerHalfU = Math.max(0.04, NICHE_U_HALF - PLAYER_RADIUS / Math.max(R_OUTER, r));
          nextU = Math.max(matchedNiche - innerHalfU, Math.min(matchedNiche + innerHalfU, nextU));
          nx = Math.cos(nextU) * r;
          nz = Math.sin(nextU) * r;
        }
      } else {
        const s = stairOuterMaxR / r;
        nx *= s;
        nz *= s;
        r = stairOuterMaxR;
      }
    }
  }

  newAngle = Math.atan2(nz, nx);
  const finalDTheta = wrapDeltaAngle(prevAngle, newAngle);
  nextU = Math.max(-0.22, Math.min(MAX_U + 0.12, prev.u + finalDTheta));
  const finalNicheU = getMatchingNicheU(nextU, NICHE_U_HALF + 0.08);
  const inNiche = isInsideNiche(nextU, r);
  const inLowNiche =
    r > stairOuterMaxR + 0.02 && finalNicheU !== null && isLowNicheU(finalNicheU);

  return {
    x: nx,
    z: nz,
    u: nextU,
    y: floorHeightAtU(nextU),
    inNiche,
    inLowNiche,
    blockedByLowLintel,
    reachedExit: isAtExit(nextU, r),
    onRottenStep: isNearRottenStep(nextU),
  };
}

export function getProgressPercent(u: number): number {
  const pct = (1 - Math.max(0, Math.min(MAX_U, u)) / MAX_U) * 100;
  return Math.round(pct);
}

// Albasty Spiral Patrol & Stealth Detection Pure Logic (fair, tense, survivable!)
export type AlbastySpiralMode = 'patrol' | 'combing' | 'chase' | 'screamer';

export interface AlbastySpiralState {
  u: number;
  radius: number;
  dir: -1 | 1;
  mode: AlbastySpiralMode;
  modeTimer: number;
  suspicion: number; // 0..100
  graceTimer: number; // Opening seconds where she stays patrolling safely below so player can spot first crevice!
  caught: boolean;
}

export interface AlbastyStepInput {
  playerU: number;
  playerRadius: number;
  inNiche: boolean;
  holdingBreath: boolean;
  breathDepletedGasp: boolean;
  flashlightOn: boolean;
  running: boolean;
  moving: boolean;
  crouching: boolean;
  onRottenStep: boolean;
  dt: number;
}

export const ALBASTY_PATROL_SPEED_RAD = 0.78; // ~2.15 m/s sweeping up & down rapidly
export const ALBASTY_ALERT_SPEED_RAD = 1.18; // ~3.25 m/s when drawn by loud noise
export const ALBASTY_CHASE_SPEED_RAD = 1.68; // ~4.62 m/s — FASTER than player sprint (3.85 m/s)!

export function createInitialAlbastyState(
  startU = START_U - Math.PI * 3.8,
  graceTimer = 8
): AlbastySpiralState {
  return {
    u: Math.max(1.2, Math.min(MAX_U - 1.0, startU)),
    radius: 2.75,
    dir: 1, // Sweeps upward from ~2 floors below; opening grace keeps first crevice fair!
    mode: 'patrol',
    modeTimer: 0,
    suspicion: 0,
    graceTimer,
    caught: false,
  };
}

export function stepAlbastyOnSpiral(
  prev: AlbastySpiralState,
  input: AlbastyStepInput
): AlbastySpiralState {
  const dt = Math.max(0, Math.min(0.1, input.dt));
  let u = prev.u;
  let radius = prev.radius;
  let dir = prev.dir;
  let mode: AlbastySpiralMode = prev.mode;
  let modeTimer = Math.max(0, prev.modeTimer - dt);
  let suspicion = prev.suspicion;
  let graceTimer = Math.max(0, prev.graceTimer - dt);
  let caught = false;

  const uDiff = input.playerU - u;
  const absUDiff = Math.abs(uDiff);
  const pA = pointOnSpiral(u, radius);
  const pP = pointOnSpiral(input.playerU, input.playerRadius);
  const dist3d = Math.hypot(pA.x - pP.x, pA.y - pP.y, pA.z - pP.z);

  const stepNoise =
    input.running ? 1.8 : input.moving && !input.crouching ? 0.75 : input.moving ? 0.2 : 0;
  const rottenPenalty = input.moving && input.onRottenStep ? (input.crouching ? 0.25 : 1.1) : 0;
  const gaspPenalty = input.breathDepletedGasp ? 2.5 : 0;

  // Player tucked inside a crevice (щель) with breath held — OR crouched with flashlight off — stays hidden!
  const effectivelyHidden =
    input.inNiche &&
    !input.running &&
    !input.breathDepletedGasp &&
    (!input.flashlightOn || input.holdingBreath);

  let pressure = 0;
  if (graceTimer <= 0 && absUDiff < Math.PI * 1.65) {
    const prox = 1 - absUDiff / (Math.PI * 1.65);
    if (effectivelyHidden) {
      if (input.holdingBreath) {
        pressure = -50;
      } else if (absUDiff < 0.5 && input.flashlightOn) {
        pressure = 14;
      } else if (absUDiff < 0.35 && !input.holdingBreath) {
        pressure = 8;
      } else {
        pressure = -24;
      }
    } else {
      const lightBonus = input.flashlightOn ? 26 : 6;
      pressure = (lightBonus + (stepNoise + rottenPenalty) * 28) * (0.35 + prox * 1.25);
      if (absUDiff < 0.68 && !input.inNiche) {
        pressure += 48; // Close visual sightline on stairs
      }
    }
    if (gaspPenalty > 0 && absUDiff < Math.PI * 1.2) {
      pressure += 75;
    }
  } else {
    pressure = -28;
  }

  const loudFar =
    graceTimer <= 0 &&
    (input.running || (input.moving && input.onRottenStep && !input.crouching) || input.breathDepletedGasp) &&
    absUDiff < Math.PI * 3.8;

  suspicion = Math.max(0, Math.min(100, suspicion + pressure * dt));

  if (mode === 'screamer') {
    return { u, radius, dir, mode: 'screamer', modeTimer, suspicion: 100, graceTimer, caught: true };
  }

  if (graceTimer <= 0 && (suspicion >= 80 || (!effectivelyHidden && dist3d < 2.8 && absUDiff < 0.55))) {
    mode = 'chase';
  } else if (mode === 'chase' && suspicion < 30 && effectivelyHidden) {
    mode = 'combing';
    modeTimer = 2.6;
  } else if (mode === 'chase' && suspicion < 18) {
    mode = 'patrol';
  } else if (mode === 'combing' && modeTimer <= 0) {
    mode = 'patrol';
    // Continue patrolling past the hidden player instead of turning straight back on top of them!
    dir = prev.dir;
  }

  // Sweeping patrol band across player's floors (2.6–3.4 floors around player)
  const bandMin = Math.max(0.55, input.playerU - Math.PI * 3.8);
  const bandMax = Math.min(MAX_U - 0.35, input.playerU + Math.PI * 3.4);

  if (mode === 'chase') {
    // Albasty chase (1.68 rad/s ~= 4.62 m/s) is faster than player sprint (3.85 m/s) — hide in crevices!
    const chaseSpeed = ALBASTY_CHASE_SPEED_RAD;
    dir = uDiff >= 0 ? 1 : -1;
    u += dir * chaseSpeed * dt;
    const targetR = input.inNiche && !effectivelyHidden ? Math.min(R_OUTER - 0.1, input.playerRadius) : 2.75;
    radius += (targetR - radius) * Math.min(1, dt * 4);
  } else if (mode === 'combing') {
    // Haunting comb scrape right outside the crevice before drifting onward
    u += dir * 0.14 * dt;
    radius += (2.8 - radius) * Math.min(1, dt * 2.5);
  } else {
    // Rapid patrol up & down forcing frequent hiding inside crevices
    const patrolSpeed = loudFar ? ALBASTY_ALERT_SPEED_RAD : ALBASTY_PATROL_SPEED_RAD;
    if (graceTimer > 0) {
      // During opening grace window, gently drift along lower floors so player can orient safely
      if (u >= input.playerU - Math.PI * 1.9) dir = -1;
      if (u <= input.playerU - Math.PI * 4.8) dir = 1;
    } else if (loudFar) {
      dir = uDiff >= 0 ? 1 : -1;
    } else {
      if (u <= bandMin) dir = 1;
      if (u >= bandMax) dir = -1;
      if (absUDiff > Math.PI * 5.2) {
        u = input.playerU - Math.sign(uDiff || 1) * Math.PI * 4.0;
      }
    }
    u += dir * patrolSpeed * dt;
    radius += (2.75 - radius) * Math.min(1, dt * 2);

    if (
      graceTimer <= 0 &&
      !loudFar &&
      absUDiff < Math.PI * 0.85 &&
      absUDiff > 0.35 &&
      Math.sin(u * 2.2) > 0.985 &&
      modeTimer <= 0
    ) {
      mode = 'combing';
      modeTimer = 2.2;
    }
  }

  u = Math.max(0.5, Math.min(MAX_U - 0.25, u));

  // Catch check -> SCREAMER (only if not gracefully hidden and within close reach)
  if (graceTimer <= 0) {
    const postA = pointOnSpiral(u, radius);
    const postDist = Math.hypot(postA.x - pP.x, postA.y - pP.y, postA.z - pP.z);
    if (!effectivelyHidden && postDist < 1.18 && Math.abs(input.playerU - u) < 0.44) {
      mode = 'screamer';
      caught = true;
      suspicion = 100;
    }
  }

  return { u, radius, dir, mode, modeTimer, suspicion, graceTimer, caught };
}

export interface HeartbeatParams {
  active: boolean;
  bpm: number;
  volume: number;
  doubleBeatGap: number;
  intensity: number; // 0..1
}

export type AlbastyDistanceTrend = 'approaching' | 'receding' | 'steady';

export function computeHeartbeatParams(
  albastyDist: number,
  mode: AlbastySpiralMode,
  holdingBreath: boolean,
  breathPct = 100
): HeartbeatParams {
  const maxHearDist = 18;
  const d = Math.max(0, albastyDist);
  const linearProx = Math.max(0, Math.min(1, 1 - d / maxHearDist));
  // Steep curve so heart races dramatically as she closes from 8m to 0m!
  const curvedProx = Math.pow(linearProx, 1.55);
  const modeBoost = mode === 'chase' ? 0.35 : mode === 'combing' ? 0.08 : 0;
  // Holding breath accelerates the heartbeat immediately and ramps up strongly as air runs out
  const breathStrain = holdingBreath
    ? 1 - Math.max(0, Math.min(100, breathPct)) / 100
    : 0;
  const breathBoost = holdingBreath ? 0.24 + breathStrain * 0.56 : 0;
  const intensity = Math.max(0, Math.min(1, curvedProx + modeBoost + breathBoost));

  if (intensity < 0.035) {
    return { active: false, bpm: 52, volume: 0, doubleBeatGap: 0.24, intensity: 0 };
  }

  // Ranges smoothly from calm ~56 bpm far away up to frantic ~182 bpm right next to her or out of air!
  const bpm = 56 + intensity * 126;
  const volume = 0.12 + intensity * 0.56;
  const doubleBeatGap = Math.max(0.115, 0.23 - intensity * 0.11);
  return { active: true, bpm, volume, doubleBeatGap, intensity };
}

export function classifyAlbastyDistanceTrend(
  prevDist: number,
  currDist: number,
  dt: number
): AlbastyDistanceTrend {
  if (!Number.isFinite(prevDist) || dt <= 0) return 'steady';
  const velocity = (currDist - prevDist) / dt; // negative = approaching, positive = receding
  if (velocity < -0.55) return 'approaching';
  if (velocity > 0.55) return 'receding';
  return 'steady';
}
