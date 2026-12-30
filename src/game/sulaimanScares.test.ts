import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ScareTickContext,
  createScareDirector,
  stepScareDirector,
  triggerSulaimanScare,
} from './sulaimanScares';

function baseCtx(overrides: Partial<ScareTickContext> = {}): ScareTickContext {
  return {
    dt: 0.1,
    elapsedSec: 25,
    playerX: 0,
    playerZ: 0,
    playerYaw: 0,
    playerMoving: false,
    stillTimer: 1.5,
    candleOn: false,
    sunStrength: 1.0,
    rocksThrown: 2,
    inDarkness: true,
    dooDist: 10,
    dooPetrified: false,
    beamHitX: 2,
    beamHitY: 1.7,
    beamHitZ: -3,
    beamHitNormalX: 0,
    beamHitNormalZ: 1,
    rng: () => 0.35,
    ...overrides,
  };
}

test('Stage 3 scare director never repeats the same scare consecutively', () => {
  const dir = createScareDirector();
  let prev: string | null = null;
  let triggers = 0;

  for (let i = 0; i < 40; i++) {
    dir.cooldownSec = 0;
    dir.active = null;
    const rngVal = (i * 0.29) % 1;
    const kind = stepScareDirector(dir, baseCtx({ rng: () => rngVal }));
    assert.ok(kind !== null, 'should trigger an eligible scare');
    assert.notEqual(kind, prev, 'must not repeat same scare twice in a row');
    prev = kind;
    triggers += 1;
  }
  assert.equal(triggers, 40);
});

test('echo_step emits phantom footsteps while player stands still', () => {
  const dir = createScareDirector();
  triggerSulaimanScare(dir, 'echo_step', baseCtx());
  let echoes = 0;
  for (let i = 0; i < 30; i++) {
    stepScareDirector(dir, baseCtx({ dt: 0.1 }));
    if (dir.echoStepDue) echoes += 1;
  }
  assert.equal(echoes, 3, 'echo_step should emit 3 phantom footsteps');
});

test('neat_rock_pile persists beside player hideout once triggered', () => {
  const dir = createScareDirector();
  triggerSulaimanScare(dir, 'neat_rock_pile', baseCtx({ playerX: 3, playerZ: 5 }));
  assert.equal(dir.pilePos.visible, true);
  assert.ok(Math.hypot(dir.pilePos.x - 3, dir.pilePos.z - 5) < 2.2);
});

test('no scares trigger after Döö is petrified', () => {
  const dir = createScareDirector();
  dir.cooldownSec = 0;
  const kind = stepScareDirector(dir, baseCtx({ dooPetrified: true }));
  assert.equal(kind, null);
  assert.equal(dir.active, null);
});
