import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOWL_LOOK_PITCH_THRESHOLD,
  computeEmberLightParams,
  createEmberState,
  isLookingAtBowl,
  stepEmber,
} from './emberRules';
import { JAILOO_GOAL_Z, JAILOO_SPAWN, jailooTerrainHeight, resolveJailooMove } from './jailooMap';

test('ember cools significantly faster while sprinting than walking quietly', () => {
  const quiet = createEmberState(0.8);
  const sprint = createEmberState(0.8);
  for (let i = 0; i < 40; i++) {
    stepEmber(quiet, { dt: 0.1, pitch: 0, holdingInteract: false, sprinting: false, crouching: true });
    stepEmber(sprint, { dt: 0.1, pitch: 0, holdingInteract: false, sprinting: true, crouching: false });
  }
  assert.ok(quiet.ember > sprint.ember + 0.07, 'sprinting should dim ember notably faster');
});

test('holding E only fans the ember when looking down toward the bowl', () => {
  assert.equal(isLookingAtBowl(0), false);
  assert.equal(isLookingAtBowl(BOWL_LOOK_PITCH_THRESHOLD - 0.05), true);

  const forward = createEmberState(0.4);
  stepEmber(forward, { dt: 1.0, pitch: 0, holdingInteract: true, sprinting: false, crouching: false });
  assert.equal(forward.blowing, false);
  assert.ok(forward.ember < 0.4, 'looking forward + E must NOT fan the ember');

  const down = createEmberState(0.4);
  stepEmber(down, { dt: 1.0, pitch: -0.55, holdingInteract: true, sprinting: false, crouching: false });
  assert.equal(down.blowing, true);
  assert.ok(down.ember > 0.65, 'looking down + E must brighten the ember');
});

test('brighter ember yields stronger light intensity and farther fog visibility', () => {
  const dim = computeEmberLightParams(0.15);
  const bright = computeEmberLightParams(0.95);
  assert.ok(bright.intensity > dim.intensity * 3);
  assert.ok(bright.distance > dim.distance * 2);
  assert.ok(bright.fogFar > dim.fogFar + 15);
});

test('ember reaching zero flags extinguished state', () => {
  const state = createEmberState(0.05);
  for (let i = 0; i < 40; i++) {
    stepEmber(state, { dt: 0.25, pitch: 0, holdingInteract: false, sprinting: true, crouching: false });
  }
  assert.equal(state.ember, 0);
  assert.equal(state.extinguished, true);
});

test('jailoo meadow remains walkable from spawn all the way to grandma yurt', () => {
  assert.ok(Number.isFinite(jailooTerrainHeight(JAILOO_SPAWN.x, JAILOO_SPAWN.z)));
  let x = JAILOO_SPAWN.x;
  let z = JAILOO_SPAWN.z;
  for (let i = 0; i < 200; i++) {
    const res = resolveJailooMove(x, z, 0, -0.7);
    x = res.x;
    z = res.z;
  }
  assert.ok(z <= JAILOO_GOAL_Z + 4.5, `expected to reach goal yurt threshold, stopped at z=${z}`);
});
