import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampDt,
  computeDetectionScore,
  computeNoiseRadius,
  createInitialAlbastyAI,
  parseSaveProgress,
  resolveCircleVsAABB,
  resolveCollisions,
  stepAlbastyAI,
  updateBattery,
  updateBreath,
  updateStamina,
} from './rules';

test('clampDt limits extreme frame spikes', () => {
  assert.equal(clampDt(0.5), 0.05);
  assert.equal(clampDt(0.016), 0.016);
  assert.equal(clampDt(-1), 0.016);
});

test('noise radius distinguishes crouching, walking, running, and hiding with breath hold', () => {
  const crouch = computeNoiseRadius({
    moveSpeed: 1.6,
    stance: 'crouching',
    running: false,
    flashlightOn: false,
    holdingBreath: false,
  });
  const walk = computeNoiseRadius({
    moveSpeed: 2.8,
    stance: 'standing',
    running: false,
    flashlightOn: false,
    holdingBreath: false,
  });
  const run = computeNoiseRadius({
    moveSpeed: 5.0,
    stance: 'standing',
    running: true,
    flashlightOn: false,
    holdingBreath: false,
  });
  const hiddenBreath = computeNoiseRadius({
    moveSpeed: 0,
    stance: 'hidden',
    running: false,
    flashlightOn: false,
    holdingBreath: true,
  });

  assert.ok(hiddenBreath < crouch);
  assert.ok(crouch < walk);
  assert.ok(walk < run);
});

test('detection score increases with flashlight and drops when hidden holding breath', () => {
  const base = computeDetectionScore({
    distance: 15,
    inVisionCone: true,
    hasLineOfSight: true,
    stance: 'standing',
    flashlightOn: false,
    noiseRadius: 0.6,
    holdingBreath: false,
    wardrobeMemoryCount: 0,
  });
  const lit = computeDetectionScore({
    distance: 15,
    inVisionCone: true,
    hasLineOfSight: true,
    stance: 'standing',
    flashlightOn: true,
    noiseRadius: 0.6,
    holdingBreath: false,
    wardrobeMemoryCount: 0,
  });
  const hidden = computeDetectionScore({
    distance: 1.5,
    inVisionCone: true,
    hasLineOfSight: true,
    stance: 'hidden',
    flashlightOn: false,
    noiseRadius: 0,
    holdingBreath: true,
    wardrobeMemoryCount: 3,
  });

  assert.ok(lit > base);
  assert.equal(hidden, 0);
});

test('battery, stamina, and breath drain and recover within bounds', () => {
  const bat = updateBattery(5, true, 10);
  assert.equal(bat.battery, 0);
  assert.equal(bat.forcedOff, true);

  assert.ok(updateStamina(50, true, true, 1) < 50);
  assert.ok(updateStamina(50, false, false, 1) > 50);

  const breathOut = updateBreath(10, true, true, 2);
  assert.equal(breathOut.breath, 0);
  assert.equal(breathOut.exhausted, true);
});

test('resolveCircleVsAABB pushes player outside solid walls', () => {
  const box = { id: 'wall', minX: 0, maxX: 4, minZ: 0, maxZ: 2 };
  const resolved = resolveCircleVsAABB({ x: 0.2, z: 1 }, 0.5, box);
  assert.ok(resolved.x <= -0.5 + 1e-6);

  const clamped = resolveCollisions({ x: 100, z: 0 }, 0.5, [], [], 32);
  assert.ok(Math.hypot(clamped.x, clamped.z) <= 32.001);
});

test('Albasty AI transitions patrol -> combing -> chase and remembers overused wardrobe', () => {
  let ai = createInitialAlbastyAI();
  ai = stepAlbastyAI(
    ai,
    { x: 5, z: 5 },
    {
      dt: 0.1,
      distanceToPlayer: 12,
      detectionScore: 0,
      playerHidden: false,
      playerHoldingBreath: false,
      wardrobePos: { x: 1, z: 1 },
      reachedTarget: true,
      hairCollected: false,
    },
    4
  );
  assert.equal(ai.state, 'combing');

  ai = stepAlbastyAI(
    ai,
    { x: 2, z: 2 },
    {
      dt: 0.1,
      distanceToPlayer: 3,
      detectionScore: 1.0,
      playerHidden: false,
      playerHoldingBreath: false,
      wardrobePos: { x: 1, z: 1 },
      reachedTarget: false,
      hairCollected: false,
    },
    4
  );
  assert.equal(ai.state, 'chase');

  // Repeated hiding causes Albasty to inspect the wardrobe
  ai.wardrobeMemoryCount = 2;
  ai = stepAlbastyAI(
    ai,
    { x: 1, z: 1 },
    {
      dt: 0.1,
      distanceToPlayer: 2,
      detectionScore: 0.5,
      playerHidden: true,
      playerHoldingBreath: false,
      wardrobePos: { x: 1, z: 1 },
      reachedTarget: false,
      hairCollected: false,
    },
    4
  );
  assert.equal(ai.state, 'search');
  assert.equal(ai.inspectingWardrobe, true);

  // Collecting the hair strand banishes Albasty
  ai = stepAlbastyAI(
    ai,
    { x: 0, z: 0 },
    {
      dt: 0.1,
      distanceToPlayer: 5,
      detectionScore: 0,
      playerHidden: false,
      playerHoldingBreath: false,
      wardrobePos: { x: 1, z: 1 },
      reachedTarget: false,
      hairCollected: true,
    },
    4
  );
  assert.equal(ai.state, 'banished');
});

test('save progress parsing safely falls back on malformed JSON', () => {
  const fallback = parseSaveProgress('{bad json');
  assert.equal(fallback.unlockedStage, 1);
  assert.equal(fallback.language, 'ru');

  const valid = parseSaveProgress(
    JSON.stringify({
      unlockedStage: 2,
      buranaCleared: true,
      bestTimeSec: 94.2,
      language: 'ky',
      quality: 'high',
      muted: true,
      tabletRead: true,
    })
  );
  assert.equal(valid.language, 'ky');
  assert.equal(valid.quality, 'high');
  assert.equal(valid.buranaCleared, true);
  assert.equal(valid.bestTimeSec, 94.2);
});
