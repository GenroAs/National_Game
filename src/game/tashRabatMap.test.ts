import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TASH_CELL,
  TASH_GRID,
  TASH_HEARTH_POS,
  TASH_PIT_HALF_SIZE,
  TASH_PIT_POS,
  TASH_PLAYER_RADIUS,
  TASH_ROOMS,
  TASH_SPAWN,
  TASH_WELL_OUTER_RADIUS,
  TASH_WELL_POS,
  getReachableCellKeys,
  gridToWorld,
  resolveTashRabatMove,
  worldToGrid,
} from './tashRabatMap';

test('all 25 numbered rooms from the Tash-Rabat blueprint exist and are reachable from the main entrance', () => {
  const reachable = getReachableCellKeys();
  for (let num = 1; num <= 25; num++) {
    const room = TASH_ROOMS.find((rm) => rm.number === num);
    assert.ok(room, `Missing blueprint room #${num}`);
    const centerC = Math.floor((room.minCol + room.maxCol) / 2);
    const centerR = Math.floor((room.minRow + room.maxRow) / 2);
    assert.ok(
      reachable.has(`${centerC},${centerR}`),
      `Room #${num} (${room.id}) center (${centerC},${centerR}) is NOT reachable from spawn!`
    );
  }
});

test('blueprint floor types match stone, gravel, and earth legend', () => {
  const hall15 = TASH_ROOMS.find((r) => r.number === 15)!;
  const g17 = TASH_ROOMS.find((r) => r.number === 17)!;
  const g24 = TASH_ROOMS.find((r) => r.number === 24)!;
  const cell1 = TASH_ROOMS.find((r) => r.number === 1)!;
  assert.equal(hall15.floor, 'stone');
  assert.equal(g17.floor, 'gravel');
  assert.equal(g24.floor, 'gravel');
  assert.equal(cell1.floor, 'earth');
});

test('low cell doorway blocks standing player and lets crouched player duck under cleanly', () => {
  // Cell 6 doorway at (12, 23) between cell 6 (row 22) and west corridor (row 24)
  assert.equal(TASH_GRID[23][12].lowDoorway, true);
  const start = gridToWorld(12, 24);

  const stand = resolveTashRabatMove(start.x, start.z, 0, -TASH_CELL * 0.9, false);
  assert.equal(stand.blockedByLowDoor, true);
  assert.equal(worldToGrid(stand.x, stand.z).row, 24);

  const crouch = resolveTashRabatMove(start.x, start.z, 0, -TASH_CELL * 0.9, true);
  assert.equal(crouch.blockedByLowDoor, false);
  assert.equal(worldToGrid(crouch.x, crouch.z).row, 23);
});

test('solid walls, hearth, well, and pit-zindan guardrail prevent clipping', () => {
  // Try walking straight south past closed main door wall
  const southTry = resolveTashRabatMove(TASH_SPAWN.x, TASH_SPAWN.z, 0, TASH_CELL * 3, false);
  assert.ok(worldToGrid(southTry.x, southTry.z).row <= 34);

  // Try walking straight into central hearth in hall 15
  const hearthTry = resolveTashRabatMove(TASH_HEARTH_POS.x + 1.5, TASH_HEARTH_POS.z, -1.6, 0, false);
  assert.ok(Math.hypot(hearthTry.x - TASH_HEARTH_POS.x, hearthTry.z - TASH_HEARTH_POS.z) >= 0.85 + TASH_PLAYER_RADIUS - 1e-3);

  // Try walking into well shaft 25
  const wellTry = resolveTashRabatMove(TASH_WELL_POS.x - 1.3, TASH_WELL_POS.z, 1.3, 0, false);
  assert.ok(
    Math.hypot(wellTry.x - TASH_WELL_POS.x, wellTry.z - TASH_WELL_POS.z) >=
      TASH_WELL_OUTER_RADIUS + TASH_PLAYER_RADIUS - 1e-3
  );

  // Try walking into zindan pit 20
  const pitTry = resolveTashRabatMove(TASH_PIT_POS.x + 1.4, TASH_PIT_POS.z, -1.4, 0, false);
  assert.ok(pitTry.x >= TASH_PIT_POS.x + TASH_PIT_HALF_SIZE + TASH_PLAYER_RADIUS - 1e-3);
});
