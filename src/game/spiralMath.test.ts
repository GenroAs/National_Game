import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALBASTY_CHASE_SPEED_RAD,
  FIRST_NICHE_U,
  MAX_U,
  NICHES,
  NICHE_OUTER_R,
  NICHE_U_HALF,
  R_INNER,
  R_OUTER,
  PLAYER_RADIUS,
  SPIRAL_CROUCH_SPEED,
  SPIRAL_RUN_SPEED,
  SPIRAL_WALK_SPEED,
  START_RADIUS,
  START_U,
  TIERS,
  TIER_HEIGHT,
  classifyAlbastyDistanceTrend,
  computeHeartbeatParams,
  createInitialAlbastyState,
  floorHeightAtU,
  getProgressPercent,
  isLowNicheU,
  moveOnSpiral,
  stepAlbastyOnSpiral,
  tierAtU,
} from './spiralMath';

test('floorHeightAtU spans 18 full tiers linearly from bottom exit to top', () => {
  assert.equal(TIERS, 18);
  assert.equal(floorHeightAtU(0), 0);
  assert.ok(Math.abs(floorHeightAtU(Math.PI * 2) - TIER_HEIGHT) < 1e-6);
  assert.ok(Math.abs(floorHeightAtU(MAX_U) - TIER_HEIGHT * TIERS) < 1e-6);
  assert.equal(tierAtU(START_U), TIERS);
  assert.equal(tierAtU(Math.PI * 19), 10);
  assert.equal(tierAtU(Math.PI * 1), 1);
  assert.equal(tierAtU(0.1), 0);
});

test('moveOnSpiral enforces inner column and outer wall collisions', () => {
  const start = {
    x: Math.cos(START_U) * START_RADIUS,
    z: Math.sin(START_U) * START_RADIUS,
    u: START_U,
  };
  const hitInner = moveOnSpiral(start, -3.5, 0);
  assert.ok(Math.hypot(hitInner.x, hitInner.z) >= R_INNER + PLAYER_RADIUS - 1e-4);

  const hitOuter = moveOnSpiral(start, 4.0, 0);
  assert.ok(Math.hypot(hitOuter.x, hitOuter.z) <= R_OUTER - PLAYER_RADIUS + 1e-4);
});

test('player can reliably walk OR crouch from spawn straight into the FIRST hiding crevice before Albasty arrives', () => {
  assert.ok(NICHES.length >= 24);
  for (const [speed, crouching] of [
    [SPIRAL_WALK_SPEED, false],
    [SPIRAL_CROUCH_SPEED, true],
  ] as const) {
    let p = {
      x: Math.cos(START_U) * START_RADIUS,
      z: Math.sin(START_U) * START_RADIUS,
      u: START_U,
    };
    let alb = createInitialAlbastyState();
    let entered = false;

    for (let step = 0; step < 300; step++) {
      const dt = 0.05;
      if (p.u > FIRST_NICHE_U + 0.03) {
        const dx = Math.sin(p.u) * speed * dt;
        const dz = -Math.cos(p.u) * speed * dt;
        const next = moveOnSpiral(p, dx, dz);
        p = { x: next.x, z: next.z, u: next.u };
      } else {
        const dx = Math.cos(FIRST_NICHE_U) * speed * dt;
        const dz = Math.sin(FIRST_NICHE_U) * speed * dt;
        const next = moveOnSpiral(p, dx, dz);
        p = { x: next.x, z: next.z, u: next.u };
        if (next.inNiche) {
          entered = true;
          break;
        }
      }
      alb = stepAlbastyOnSpiral(alb, {
        playerU: p.u,
        playerRadius: Math.hypot(p.x, p.z),
        inNiche: false,
        holdingBreath: false,
        breathDepletedGasp: false,
        flashlightOn: true,
        running: false,
        moving: true,
        crouching,
        onRottenStep: false,
        dt,
      });
      assert.equal(alb.caught, false, `Player caught before reaching first niche (crouching=${crouching})`);
    }
    assert.equal(entered, true, `Failed to enter first niche (crouching=${crouching})`);
  }
});

test('Albasty ignores hidden breath-holding player and catches exposed player after grace period', () => {
  const sampleNiche = NICHES[10];
  let alb = createInitialAlbastyState(sampleNiche - 0.55, 0);

  for (let i = 0; i < 40; i++) {
    alb = stepAlbastyOnSpiral(alb, {
      playerU: sampleNiche,
      playerRadius: R_OUTER + 0.45,
      inNiche: true,
      holdingBreath: true,
      breathDepletedGasp: false,
      flashlightOn: false,
      running: false,
      moving: false,
      crouching: true,
      onRottenStep: false,
      dt: 0.05,
    });
  }
  assert.equal(alb.caught, false);
  assert.ok(alb.suspicion < 20);

  let exposed = createInitialAlbastyState(sampleNiche - 0.4, 0);
  for (let i = 0; i < 120; i++) {
    exposed = stepAlbastyOnSpiral(exposed, {
      playerU: sampleNiche,
      playerRadius: 2.75,
      inNiche: false,
      holdingBreath: false,
      breathDepletedGasp: false,
      flashlightOn: true,
      running: false,
      moving: false,
      crouching: false,
      onRottenStep: false,
      dt: 0.05,
    });
    if (exposed.caught) break;
  }
  assert.equal(exposed.caught, true);
  assert.equal(exposed.mode, 'screamer');
});

test('getProgressPercent increases from 0 at top to 100 at exit', () => {
  assert.equal(getProgressPercent(MAX_U), 0);
  assert.equal(getProgressPercent(MAX_U / 2), 50);
  assert.equal(getProgressPercent(0), 100);
});

test('moving left or right inside a hiding crevice hits the solid side wall instead of clipping back to stairs', () => {
  const nicheU = FIRST_NICHE_U;
  const insideR = R_OUTER + 0.45;
  let p = {
    x: Math.cos(nicheU) * insideR,
    z: Math.sin(nicheU) * insideR,
    u: nicheU,
  };

  // Push strongly left (positive tangential angle) for 60 ticks
  for (let i = 0; i < 60; i++) {
    const dx = -Math.sin(p.u) * 3.0 * 0.05;
    const dz = Math.cos(p.u) * 3.0 * 0.05;
    const next = moveOnSpiral(p, dx, dz, true);
    p = { x: next.x, z: next.z, u: next.u };
    const r = Math.hypot(p.x, p.z);
    assert.ok(r > R_OUTER - PLAYER_RADIUS + 0.05, `Teleported onto stairs moving left (r=${r})`);
    assert.ok(Math.abs(p.u - nicheU) < NICHE_U_HALF, `Clipped past left crevice wall (du=${p.u - nicheU})`);
    assert.ok(r < NICHE_OUTER_R, 'Clipped past back wall');
  }

  // Push strongly right (negative tangential angle) for 60 ticks
  for (let i = 0; i < 60; i++) {
    const dx = Math.sin(p.u) * 3.0 * 0.05;
    const dz = -Math.cos(p.u) * 3.0 * 0.05;
    const next = moveOnSpiral(p, dx, dz, true);
    p = { x: next.x, z: next.z, u: next.u };
    const r = Math.hypot(p.x, p.z);
    assert.ok(r > R_OUTER - PLAYER_RADIUS + 0.05, `Teleported onto stairs moving right (r=${r})`);
    assert.ok(Math.abs(p.u - nicheU) < NICHE_U_HALF, `Clipped past right crevice wall (du=${p.u - nicheU})`);
  }
});

test('low crevice blocks standing player and lets crouched player enter cleanly', () => {
  const lowNicheU = NICHES[NICHES.length - 2];
  assert.equal(isLowNicheU(lowNicheU), true, 'Expected 2nd crevice from top to be a low crouch-only crevice');

  const outsideR = R_OUTER - PLAYER_RADIUS - 0.1;
  const start = {
    x: Math.cos(lowNicheU) * outsideR,
    z: Math.sin(lowNicheU) * outsideR,
    u: lowNicheU,
  };

  // Standing player tries to walk straight outward into low crevice
  const standAttempt = moveOnSpiral(start, Math.cos(lowNicheU) * 1.2, Math.sin(lowNicheU) * 1.2, false);
  assert.equal(standAttempt.inNiche, false);
  assert.equal(standAttempt.blockedByLowLintel, true);
  assert.ok(Math.hypot(standAttempt.x, standAttempt.z) <= R_OUTER - PLAYER_RADIUS + 1e-4);

  // Crouched player enters cleanly
  const crouchAttempt = moveOnSpiral(start, Math.cos(lowNicheU) * 1.2, Math.sin(lowNicheU) * 1.2, true);
  assert.equal(crouchAttempt.inNiche, true);
  assert.equal(crouchAttempt.inLowNiche, true);
  assert.equal(crouchAttempt.blockedByLowLintel, false);
});

test('Albasty chase speed exceeds player sprint speed so hiding is required', () => {
  const albastyLinearChase = ALBASTY_CHASE_SPEED_RAD * 2.75;
  assert.ok(
    albastyLinearChase > SPIRAL_RUN_SPEED,
    `Expected Albasty chase (${albastyLinearChase.toFixed(2)} m/s) > player sprint (${SPIRAL_RUN_SPEED} m/s)`
  );
});

test('heartbeat speeds up steeply as Albasty gets closer and slows when she leaves', () => {
  const far = computeHeartbeatParams(22, 'patrol', false);
  const mid = computeHeartbeatParams(10, 'patrol', false);
  const close = computeHeartbeatParams(3, 'patrol', false);
  const chase = computeHeartbeatParams(2, 'chase', false);

  assert.equal(far.active, false);
  assert.equal(mid.active, true);
  assert.ok(close.bpm > mid.bpm + 35, `Expected close BPM (${close.bpm}) much higher than mid (${mid.bpm})`);
  assert.ok(chase.bpm >= 175, `Expected frantic chase BPM >= 175, got ${chase.bpm}`);
  assert.ok(close.volume > mid.volume);
  assert.ok(close.doubleBeatGap < mid.doubleBeatGap);

  assert.equal(classifyAlbastyDistanceTrend(10, 9.8, 0.1), 'approaching');
  assert.equal(classifyAlbastyDistanceTrend(8, 8.2, 0.1), 'receding');
  assert.equal(classifyAlbastyDistanceTrend(8, 8.01, 0.1), 'steady');

  // Holding breath accelerates heartbeat even far away, and ramps up steeply as breath runs low
  const holdStart = computeHeartbeatParams(22, 'patrol', true, 100);
  const holdLow = computeHeartbeatParams(22, 'patrol', true, 15);
  const midHold = computeHeartbeatParams(10, 'patrol', true, 50);

  assert.equal(holdStart.active, true);
  assert.ok(holdStart.bpm >= 80, `Expected hold-breath BPM >= 80, got ${holdStart.bpm}`);
  assert.ok(holdLow.bpm > holdStart.bpm + 40, `Expected low-breath BPM (${holdLow.bpm}) much higher than start (${holdStart.bpm})`);
  assert.ok(midHold.bpm > mid.bpm + 30, `Expected holding breath near Albasty (${midHold.bpm}) to outpace normal mid (${mid.bpm})`);
});
