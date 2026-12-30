import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TUNDUK_SHARD_ORDER,
  collectShard,
  countShardsFound,
  countShardsInserted,
  createInitialObjectiveState,
  getJezSpeedMultiplier,
  insertNextCarriedShard,
} from './tashRabatItems';
import { TASH_CELL_SHARD_SPOTS, TASH_DOORWAYS, TASH_ROOMS, getReachableCellKeys } from './tashRabatMap';

test('all 12 random cell shard spots are reachable and unobstructed', () => {
  const reachable = getReachableCellKeys();
  assert.equal(TASH_CELL_SHARD_SPOTS.length, 12);
  for (const spot of TASH_CELL_SHARD_SPOTS) {
    assert.ok(
      reachable.has(`${spot.col},${spot.row}`),
      `Cell shard spot ${spot.roomId} (${spot.col},${spot.row}) is NOT reachable`
    );
  }
});

test('hall 15 has no stray interior doorway frame at (17, 14)', () => {
  const hall15 = TASH_ROOMS.find((r) => r.id === 'hall_15')!;
  const interiorDoor = TASH_DOORWAYS.find(
    (d) =>
      d.col >= hall15.minCol &&
      d.col <= hall15.maxCol &&
      d.row >= hall15.minRow &&
      d.row <= hall15.maxRow
  );
  assert.equal(interiorDoor, undefined, 'No doorway frame should stand inside Hall 15');
});

test('collecting and inserting all 4 tunduk shards opens main door and escalates Jez speed', () => {
  const state = createInitialObjectiveState(() => 0.42);
  assert.equal(countShardsFound(state), 0);
  assert.equal(countShardsInserted(state), 0);
  assert.equal(state.doorOpen, false);
  assert.equal(getJezSpeedMultiplier(0), 1.0);

  let prevSpeed = getJezSpeedMultiplier(0);
  for (let i = 0; i < TUNDUK_SHARD_ORDER.length; i++) {
    const id = TUNDUK_SHARD_ORDER[i];
    assert.equal(collectShard(state, id), true);
    assert.equal(collectShard(state, id), false, 'duplicate pickup must be rejected');
    assert.equal(countShardsFound(state), i + 1);
    const nextSpeed = getJezSpeedMultiplier(countShardsFound(state));
    assert.ok(nextSpeed > prevSpeed, 'speed multiplier must rise with every shard found');
    prevSpeed = nextSpeed;
  }

  for (let i = 0; i < 4; i++) {
    const res = insertNextCarriedShard(state);
    assert.ok(res.insertedId !== null);
    assert.equal(res.totalInserted, i + 1);
    assert.equal(res.completed, i === 3);
    assert.equal(state.doorOpen, i === 3);
  }
  assert.equal(insertNextCarriedShard(state).insertedId, null);
});
