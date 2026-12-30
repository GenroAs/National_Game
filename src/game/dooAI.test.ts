import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DOO_PETRIFY_TIME,
  createDooState,
  findDooPath,
  notifyDooNoise,
  stepDooAI,
} from './dooAI';
import {
  UNIFIED_CRYSTAL,
  createUnifiedMirrors,
  gridToWorld,
} from './sulaimanUnifiedMap';

test('Döö BFS pathfinding routes around rock walls and stops outside narrow hideouts', () => {
  const from = gridToWorld(12, 12);
  const to = gridToWorld(19, 2);
  const path = findDooPath(from.x, from.z, to.x, to.z);
  assert.ok(path.length > 5, 'should find multi-tile path from pit to NE mirror');
  assert.equal(path[path.length - 1].col, 19);
  assert.equal(path[path.length - 1].row, 2);

  // Narrow inner lair (col 9, row 6) should snap outside instead of entering
  const lair = gridToWorld(9, 6);
  const snapped = findDooPath(from.x, from.z, lair.x, lair.z);
  assert.ok(snapped.length > 0);
  const last = snapped[snapped.length - 1];
  const insideNarrow = last.col >= 8 && last.col <= 11 && last.row >= 5 && last.row <= 7;
  assert.equal(insideNarrow, false, 'Döö path must not enter narrow lair hideout');
});

test('Döö hears rock distraction and loud mirror creak, and sabotages creaking mirror on arrival', () => {
  const doo = createDooState();
  const mirrors = createUnifiedMirrors();
  const m1 = mirrors[0];

  // Rock distraction pulls Döö strongly
  const rockTarget = gridToWorld(16, 12);
  const heardRock = notifyDooNoise(doo, {
    x: rockTarget.x,
    z: rockTarget.z,
    radius: 24,
    kind: 'rock',
  });
  assert.equal(heardRock, true);
  assert.equal(doo.state, 'investigate');
  assert.ok(doo.path.length > 0);

  // Place Döö right next to creaking mirror m1 -> triggers sabotage & knocks yaw
  doo.x = m1.x + 1.1;
  doo.z = m1.z;
  const heardCreak = notifyDooNoise(doo, {
    x: m1.x,
    z: m1.z,
    radius: 22,
    kind: 'creak',
    mirrorId: m1.id,
  });
  assert.equal(heardCreak, true);

  let sabotagedId: string | null = null;
  let delta = 0;
  for (let i = 0; i < 40; i++) {
    const res = stepDooAI(doo, {
      dt: 0.05,
      playerX: 99,
      playerZ: 99,
      playerCrouching: true,
      candleOn: false,
      mirrors,
      crystalFiring: false,
      sunStrength: 1,
    });
    if (res.sabotagedMirrorId) {
      sabotagedId = res.sabotagedMirrorId;
      delta = res.sabotageDeltaYaw;
      break;
    }
  }
  assert.equal(sabotagedId, m1.id, 'Döö should knock the creaking mirror off-angle');
  assert.ok(Math.abs(delta) > 0.3, 'sabotage yaw offset should noticeably break alignment');
});

test('Döö breath extinguishes a lit candle when close', () => {
  const doo = createDooState();
  const mirrors = createUnifiedMirrors();
  const res = stepDooAI(doo, {
    dt: 0.05,
    playerX: doo.x + 2.8,
    playerZ: doo.z,
    playerCrouching: false,
    candleOn: true,
    mirrors,
    crystalFiring: false,
    sunStrength: 1,
  });
  assert.equal(res.extinguishCandle, true);
  assert.equal(res.breathPlayed, true);
});

test('crystal beam petrifies Döö in the central pit only while sun shines (pauses under cloud)', () => {
  const doo = createDooState();
  const mirrors = createUnifiedMirrors();
  doo.x = UNIFIED_CRYSTAL.x;
  doo.z = UNIFIED_CRYSTAL.z;

  // Under cloud cover (sunStrength = 0), crystal beam does NOT petrify
  const cloudRes = stepDooAI(doo, {
    dt: 0.5,
    playerX: doo.x + 8,
    playerZ: doo.z,
    playerCrouching: true,
    candleOn: false,
    mirrors,
    crystalFiring: true,
    sunStrength: 0,
  });
  assert.equal(cloudRes.petrifiedJustNow, false);
  assert.equal(doo.petrifyProgress, 0);

  // Under clear sun, continuous downward beam turns Döö to stone!
  let petrified = false;
  const steps = Math.ceil((DOO_PETRIFY_TIME + 0.3) / 0.1);
  for (let i = 0; i < steps; i++) {
    const r = stepDooAI(doo, {
      dt: 0.1,
      playerX: doo.x + 8,
      playerZ: doo.z,
      playerCrouching: true,
      candleOn: false,
      mirrors,
      crystalFiring: true,
      sunStrength: 1,
    });
    if (r.petrifiedJustNow) petrified = true;
  }
  assert.equal(petrified, true);
  assert.equal(doo.state, 'petrified');
  assert.equal(doo.petrifyProgress, 1);
  assert.equal(doo.eyeOpen, 0);
});
