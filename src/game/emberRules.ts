export interface EmberState {
  /** 0 = completely extinguished, 1 = blazing hot glowing coal */
  ember: number;
  blowing: boolean;
  lookingDown: boolean;
  extinguished: boolean;
  checkpointZ: number;
}

export interface EmberTickContext {
  dt: number;
  pitch: number;
  holdingInteract: boolean;
  sprinting: boolean;
  crouching: boolean;
  /** Extra cooling factor from mountain wind gusts (0 = calm, 1 = strong gust) */
  windGust?: number;
}

export interface EmberLightParams {
  intensity: number;
  distance: number;
  fogNear: number;
  fogFar: number;
  coalScale: number;
  r: number;
  g: number;
  b: number;
}

/** Pitch angle threshold (radians) below which player is looking down at the ember bowl */
export const BOWL_LOOK_PITCH_THRESHOLD = -0.26;

export function createEmberState(initial = 0.88, checkpointZ = -1.5): EmberState {
  return {
    ember: Math.max(0.05, Math.min(1, initial)),
    blowing: false,
    lookingDown: false,
    extinguished: false,
    checkpointZ,
  };
}

export function isLookingAtBowl(pitch: number): boolean {
  return pitch <= BOWL_LOOK_PITCH_THRESHOLD;
}

/** Advance ember warmth cooling & blowing mechanics deterministically */
export function stepEmber(state: EmberState, ctx: EmberTickContext): EmberState {
  if (state.extinguished) return state;

  const lookingDown = isLookingAtBowl(ctx.pitch);
  const blowing = lookingDown && ctx.holdingInteract;

  const gust = Math.max(0, Math.min(1, ctx.windGust ?? 0));
  const moveMult = ctx.sprinting ? 2.25 : ctx.crouching ? 0.84 : 1.0;
  const coolRate = 0.0155 * moveMult + gust * 0.009;

  let nextEmber = state.ember - coolRate * ctx.dt;
  if (blowing) {
    // Blowing steady breath warms the coal noticeably faster than wind cools it
    nextEmber += 0.34 * ctx.dt;
  }

  nextEmber = Math.max(0, Math.min(1, nextEmber));
  state.ember = nextEmber;
  state.lookingDown = lookingDown;
  state.blowing = blowing;
  state.extinguished = nextEmber <= 0.0001;
  return state;
}

/**
 * Translate ember warmth (0..1) into real Three.js PointLight intensity/range and fog visibility.
 * Brighter coal pushes the dark fog curtain back; dying ember shrinks sight down to your boots.
 */
export function computeEmberLightParams(ember: number): EmberLightParams {
  const e = Math.max(0, Math.min(1, ember));
  const curve = Math.pow(e, 1.15);
  return {
    intensity: 0.35 + curve * 11.2,
    distance: 3.4 + curve * 17.5,
    fogNear: 2.0 + curve * 5.2,
    fogFar: 18.0 + curve * 36.0,
    coalScale: 0.72 + e * 0.42,
    // Deep dying crimson -> warm fiery amber -> bright white-gold core when fanned
    r: 0.65 + e * 0.35,
    g: 0.14 + curve * 0.56,
    b: 0.04 + Math.pow(e, 2.2) * 0.24,
  };
}
