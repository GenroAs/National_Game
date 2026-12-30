export type SulaimanScareKind =
  | 'breathing_rock'
  | 'beam_face'
  | 'dark_eye'
  | 'neat_rock_pile'
  | 'echo_step';

export interface ActiveSulaimanScare {
  kind: SulaimanScareKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  elapsed: number;
  duration: number;
  /** 0..1 envelope curve for smooth reveal & vanish */
  intensity: number;
  echoPlayedCount: number;
}

export interface ScareTickContext {
  dt: number;
  elapsedSec: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  playerMoving: boolean;
  stillTimer: number;
  candleOn: boolean;
  sunStrength: number;
  rocksThrown: number;
  inDarkness: boolean;
  dooDist: number;
  dooPetrified: boolean;
  /** World coordinates where beam hits a surface, if any */
  beamHitX: number | null;
  beamHitY: number | null;
  beamHitZ: number | null;
  beamHitNormalX: number;
  beamHitNormalZ: number;
  /** Random provider (0..1) for deterministic testing */
  rng?: () => number;
}

export interface ScareDirectorState {
  active: ActiveSulaimanScare | null;
  cooldownSec: number;
  lastKind: SulaimanScareKind | null;
  seenCounts: Record<SulaimanScareKind, number>;
  /** Persisted spooky rock pile location once spawned */
  pilePos: { x: number; z: number; visible: boolean };
  echoStepDue: boolean;
}

const SCARE_DURATIONS: Record<SulaimanScareKind, number> = {
  breathing_rock: 5.5,
  beam_face: 1.05,
  dark_eye: 2.35,
  neat_rock_pile: 3.0,
  echo_step: 2.4,
};

export function createScareDirector(): ScareDirectorState {
  return {
    active: null,
    cooldownSec: 11,
    lastKind: null,
    seenCounts: {
      breathing_rock: 0,
      beam_face: 0,
      dark_eye: 0,
      neat_rock_pile: 0,
      echo_step: 0,
    },
    pilePos: { x: 0, z: 0, visible: false },
    echoStepDue: false,
  };
}

function envelope(elapsed: number, duration: number, kind: SulaimanScareKind): number {
  const t = Math.max(0, Math.min(1, elapsed / duration));
  if (kind === 'beam_face') {
    // Sharp terrifying flash, then vanishes back into bare rock
    if (t < 0.14) return t / 0.14;
    if (t < 0.72) return 1.0;
    return Math.max(0, (1 - t) / 0.28);
  }
  if (kind === 'dark_eye') {
    // Slowly opens in the black void, blinks once, slams shut
    const blink = t > 0.56 && t < 0.66 ? 0.08 : 1.0;
    if (t < 0.28) return (t / 0.28) * blink;
    if (t > 0.84) return Math.max(0, (1 - t) / 0.16) * blink;
    return blink;
  }
  if (kind === 'breathing_rock') {
    return Math.sin(t * Math.PI) * (0.45 + 0.55 * Math.sin(elapsed * 2.8));
  }
  return Math.sin(t * Math.PI);
}

/** Pick an eligible rare contextual scare without ever repeating the same scare back-to-back */
export function pickEligibleScare(
  state: ScareDirectorState,
  ctx: ScareTickContext
): SulaimanScareKind | null {
  const candidates: SulaimanScareKind[] = [];

  if (ctx.inDarkness) {
    candidates.push('dark_eye');
  }
  if (ctx.sunStrength > 0.5 && ctx.beamHitX !== null && ctx.beamHitZ !== null) {
    candidates.push('beam_face');
  }
  if (!ctx.playerMoving && ctx.stillTimer >= 0.65) {
    candidates.push('echo_step');
  }
  if (ctx.rocksThrown >= 1 && !state.pilePos.visible) {
    candidates.push('neat_rock_pile');
  }
  // Always eligible in quiet cave moments
  candidates.push('breathing_rock');

  const filtered = candidates.filter((k) => k !== state.lastKind);
  if (filtered.length === 0) return candidates[0] ?? null;

  const r = (ctx.rng ?? Math.random)();
  return filtered[Math.min(filtered.length - 1, Math.floor(r * filtered.length))];
}

/** Force-start a specific scare at contextual world coordinates */
export function triggerSulaimanScare(
  state: ScareDirectorState,
  kind: SulaimanScareKind,
  ctx: ScareTickContext
): ActiveSulaimanScare {
  const sinY = Math.sin(ctx.playerYaw);
  const cosY = Math.cos(ctx.playerYaw);
  // Forward vector of player camera in Three.js (-sinY, -cosY)
  const fx = -sinY;
  const fz = -cosY;
  const rx = cosY;
  const rz = -sinY;

  let x = ctx.playerX + fx * 3.2;
  let y = 1.65;
  let z = ctx.playerZ + fz * 3.2;
  let yaw = ctx.playerYaw;

  if (kind === 'breathing_rock') {
    // Grounded rock mound seated on floor, heaving right beside the player
    const side = ((ctx.rng ?? Math.random)() < 0.5 ? -1 : 1);
    x = ctx.playerX + rx * side * 1.65 + fx * 0.9;
    y = 0.0;
    z = ctx.playerZ + rz * side * 1.65 + fz * 0.9;
    yaw = Math.atan2(ctx.playerX - x, ctx.playerZ - z);
  } else if (kind === 'beam_face' && ctx.beamHitX !== null && ctx.beamHitZ !== null) {
    x = ctx.beamHitX + ctx.beamHitNormalX * 0.14;
    y = ctx.beamHitY ?? 1.85;
    z = ctx.beamHitZ + ctx.beamHitNormalZ * 0.14;
    yaw = Math.atan2(ctx.beamHitNormalX, ctx.beamHitNormalZ);
  } else if (kind === 'dark_eye') {
    // Massive bloodshot eye opening terrifyingly close out of pitch blackness
    x = ctx.playerX + fx * 3.0;
    y = 1.68;
    z = ctx.playerZ + fz * 3.0;
    yaw = Math.atan2(ctx.playerX - x, ctx.playerZ - z);
  } else if (kind === 'neat_rock_pile') {
    // Neatly stacked bone-white stones right beside player's hiding corner/feet
    x = ctx.playerX + rx * 0.95 + fx * 0.72;
    y = 0.0;
    z = ctx.playerZ + rz * 0.95 + fz * 0.72;
    state.pilePos = { x, z, visible: true };
  } else if (kind === 'echo_step') {
    // Phantom footsteps echoing right behind the still player
    x = ctx.playerX - fx * 2.1;
    y = 0;
    z = ctx.playerZ - fz * 2.1;
  }

  const active: ActiveSulaimanScare = {
    kind,
    x,
    y,
    z,
    yaw,
    elapsed: 0,
    duration: SCARE_DURATIONS[kind],
    intensity: 0.05,
    echoPlayedCount: 0,
  };
  state.active = active;
  state.lastKind = kind;
  state.seenCounts[kind] += 1;
  // Tighter unsettling pacing: 14–24s gap between unexpected scares
  state.cooldownSec = 14 + (ctx.rng ?? Math.random)() * 10;
  return active;
}

export function stepScareDirector(
  state: ScareDirectorState,
  ctx: ScareTickContext
): SulaimanScareKind | null {
  state.echoStepDue = false;

  if (ctx.dooPetrified) {
    state.active = null;
    return null;
  }

  // Update active scare envelope & phantom echo step cues
  if (state.active) {
    state.active.elapsed += ctx.dt;
    state.active.intensity = envelope(
      state.active.elapsed,
      state.active.duration,
      state.active.kind
    );
    if (state.active.kind === 'echo_step') {
      const targetSteps = Math.min(3, Math.floor(state.active.elapsed / 0.58) + 1);
      if (targetSteps > state.active.echoPlayedCount) {
        state.active.echoPlayedCount = targetSteps;
        state.echoStepDue = true;
      }
    }
    if (state.active.elapsed >= state.active.duration) {
      state.active = null;
    }
    return null;
  }

  state.cooldownSec -= ctx.dt;
  if (state.cooldownSec > 0) return null;

  // Keep scares unexpected & avoid colliding with a lethal close chase
  if (ctx.dooDist < 3.4) {
    state.cooldownSec = 4;
    return null;
  }

  const kind = pickEligibleScare(state, ctx);
  if (!kind) return null;
  triggerSulaimanScare(state, kind, ctx);
  return kind;
}
