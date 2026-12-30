import test from 'node:test';
import assert from 'node:assert/strict';
import { TashScareDirector, TashScareId } from './tashRabatScares';

function makeRng(seed = 12345): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

test('scare director never repeats the same scare twice in a row across 50 triggers', () => {
  const dir = new TashScareDirector();
  const rng = makeRng(42);
  let prev: TashScareId | null = null;
  let triggeredCount = 0;

  const rooms = ['central_corridor', 'west_cell_corridor', 'east_cell_corridor', 'cell_5', 'well_25', 'hall_15'];
  for (let i = 0; i < 400; i++) {
    dir.cooldownTimer = Math.min(dir.cooldownTimer, 0.01);
    const hiding = i % 7 === 0;
    const roomId = rooms[i % rooms.length];
    const { triggered } = dir.tick({
      dt: 0.1,
      roomId,
      hiding,
      pullingWell: roomId === 'well_25',
      playerMoving: i % 2 === 0,
      playerStoppedRecently: i % 2 === 1,
      inPit: false,
      jezSleeping: true,
      rng,
    });
    if (triggered) {
      assert.notEqual(
        triggered.id,
        prev,
        `scare ${triggered.id} repeated back-to-back on step ${i}`
      );
      prev = triggered.id;
      triggeredCount++;
      if (triggeredCount >= 50) break;
    }
  }
  assert.ok(triggeredCount >= 50, `expected at least 50 triggers, got ${triggeredCount}`);
});

test('contextual scares trigger appropriately while hiding, at well, and in cell 5', () => {
  const dir = new TashScareDirector();
  const rng = () => 0.0; // picks first allowed candidate deterministically

  // Hiding triggers claws_slit first
  dir.cooldownTimer = 0.01;
  const hideRes = dir.tick({
    dt: 0.1,
    roomId: 'cell_1',
    hiding: true,
    pullingWell: false,
    playerMoving: false,
    playerStoppedRecently: true,
    inPit: false,
    jezSleeping: false,
    rng,
  });
  assert.equal(hideRes.triggered?.id, 'claws_slit');
  assert.equal(dir.clawsSlitActive, true);

  // Well triggers well_reflection first
  dir.cooldownTimer = 0.01;
  const wellRes = dir.tick({
    dt: 0.1,
    roomId: 'well_25',
    hiding: false,
    pullingWell: true,
    playerMoving: false,
    playerStoppedRecently: true,
    inPit: false,
    jezSleeping: false,
    rng,
  });
  assert.equal(wellRes.triggered?.id, 'well_reflection');
  assert.equal(dir.wellFaceActive, true);

  // Cell 5 triggers beshik_lullaby first
  dir.cooldownTimer = 0.01;
  const cell5Res = dir.tick({
    dt: 0.1,
    roomId: 'cell_5',
    hiding: false,
    pullingWell: false,
    playerMoving: false,
    playerStoppedRecently: true,
    inPit: false,
    jezSleeping: false,
    rng,
  });
  assert.equal(cell5Res.triggered?.id, 'beshik_lullaby');
  assert.equal(dir.beshikActive, true);
});

test('wall_footsteps plays 3 echoes plus 1 extra haunting step', () => {
  const dir = new TashScareDirector();
  dir.triggerSpecific('wall_footsteps');

  const steps: boolean[] = [];
  for (let i = 0; i < 60; i++) {
    const { playWallStep } = dir.tick({
      dt: 0.1,
      roomId: 'central_corridor',
      hiding: false,
      pullingWell: false,
      playerMoving: false,
      playerStoppedRecently: true,
      inPit: false,
      jezSleeping: false,
    });
    if (playWallStep) steps.push(playWallStep.extraStep);
  }
  assert.deepEqual(steps, [false, false, false, true]);
});

test('disappearing_travelers strictly decrements 5 -> 4 -> 3 -> 2 -> 1 -> 0 on repeated hall_14 visits', () => {
  const dir = new TashScareDirector();
  assert.equal(dir.travelersRemaining, 5);

  for (let expected = 4; expected >= 0; expected--) {
    // Enter hall_14
    dir.cooldownTimer = 10; // allow immediate trigger or silent decrement
    dir.tick({
      dt: 0.1,
      roomId: 'hall_14',
      hiding: false,
      pullingWell: false,
      playerMoving: true,
      playerStoppedRecently: false,
      inPit: false,
      jezSleeping: true,
    });
    assert.equal(dir.travelersRemaining, expected);

    // Leave hall_14 so next entry counts as a return visit
    dir.tick({
      dt: 0.1,
      roomId: 'central_corridor',
      hiding: false,
      pullingWell: false,
      playerMoving: true,
      playerStoppedRecently: false,
      inPit: false,
      jezSleeping: true,
    });
  }

  // Visiting again after 0 stays clamped at 0
  dir.tick({
    dt: 0.1,
    roomId: 'hall_14',
    hiding: false,
    pullingWell: false,
    playerMoving: true,
    playerStoppedRecently: false,
    inPit: false,
    jezSleeping: true,
  });
  assert.equal(dir.travelersRemaining, 0);
});
