import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TASH_DOORWAY_JAMBS,
  TASH_HIDING_SPOTS,
  TASH_MAIN_DOOR_POS,
  TASH_PLAYER_RADIUS,
  gridToWorld,
  resolveTashRabatMove,
  worldToGrid,
} from './tashRabatMap';
import {
  createInitialJezState,
  findGridPath,
  hasLineOfSight,
  stepJezAI,
} from './jezTyrmakAI';

test('doorway side jambs near the center block clipping through frame pillars while staying passable', () => {
  // Standard archway between central corridor (16,17) and Hall 13 (14,17) at (15,17)
  const centerDoor = gridToWorld(15, 17);
  const jamb = TASH_DOORWAY_JAMBS.find(
    (j) => Math.abs(j.x - centerDoor.x) < 0.05 && j.z < centerDoor.z
  );
  assert.ok(jamb, 'Missing north stone jamb for doorway (15,17)');

  // Walking straight through the center passes cleanly
  const pass = resolveTashRabatMove(centerDoor.x + 0.9, centerDoor.z, -1.8, 0, false);
  assert.ok(pass.x < centerDoor.x - 0.5, 'Player must walk smoothly through doorway center');

  // Trying to clip diagonally into the side stone jamb pushes player back outside the pillar
  const clip = resolveTashRabatMove(centerDoor.x, centerDoor.z, 0, -0.58, false);
  assert.ok(
    clip.z >= jamb!.z + jamb!.halfD + TASH_PLAYER_RADIUS - 1e-3,
    `Player clipped into jamb! z=${clip.z}, limit=${jamb!.z + jamb!.halfD + TASH_PLAYER_RADIUS}`
  );
});

test('double-wide Hall 15 alcove archways omit interior shared jamb seams', () => {
  const seamPos = gridToWorld(13, 11);
  const middleJamb = TASH_DOORWAY_JAMBS.find(
    (j) =>
      Math.abs(j.x - seamPos.x) < 0.05 &&
      j.z > seamPos.z &&
      j.z < seamPos.z + 1.1
  );
  assert.equal(middleJamb, undefined, 'No middle pillar should split double-wide archway (13,11)-(13,12)');
});

test('open main door allows walking freely south into the dawn exit portal', () => {
  const closed = resolveTashRabatMove(TASH_MAIN_DOOR_POS.x, TASH_MAIN_DOOR_POS.z - 0.8, 0, 1.8, false, false);
  assert.ok(closed.z <= TASH_MAIN_DOOR_POS.z + 0.1, 'Closed door must block player');

  const open = resolveTashRabatMove(TASH_MAIN_DOOR_POS.x, TASH_MAIN_DOOR_POS.z - 0.8, 0, 1.8, false, true);
  assert.ok(open.z > TASH_MAIN_DOOR_POS.z + 0.45, 'Open door must let player exit past threshold');
});

test('hiding wardrobes sit in cells and standing halls/corridors, never in chase galleries 17 or 24', () => {
  assert.ok(TASH_HIDING_SPOTS.length >= 16);
  const allowedNonCell = new Set([
    'central_corridor',
    'hall_13',
    'hall_14',
    'west_cell_corridor',
    'east_cell_corridor',
  ]);
  for (const spot of TASH_HIDING_SPOTS) {
    assert.ok(
      spot.roomId.startsWith('cell_') || allowedNonCell.has(spot.roomId),
      `Unexpected hiding spot location: ${spot.roomId}`
    );
    assert.ok(spot.roomId !== 'gallery_17' && spot.roomId !== 'gallery_24');
    const exitCell = worldToGrid(spot.exitX, spot.exitZ);
    assert.ok(exitCell.col >= 0 && exitCell.row >= 0);
  }
});

test('Jez Tyrmak BFS navigation respects walls and low-doorway gating', () => {
  // Path from Hall 15 hearth (17,11) to Hall 14 (25,17) without low doors
  const pathHalls = findGridPath(17, 11, 25, 17, false);
  assert.ok(pathHalls.length > 0, 'Jez must navigate cleanly through standing halls/doorways');

  // Cell 6 (12,21) requires a low doorway at (12,23)
  const blockedLow = findGridPath(12, 24, 12, 21, false);
  assert.equal(blockedLow.length, 0, 'Low crouch doorway must block Jez when allowLowDoors=false');

  const allowedLow = findGridPath(12, 24, 12, 21, true);
  assert.ok(allowedLow.length > 0, 'Jez should be able to duck through when allowLowDoors=true');
});

test('Jez Tyrmak wakes on loud running, catches unhidden player, and respects hiding darkness', () => {
  const jez = createInitialJezState(true);
  assert.equal(jez.state, 'sleep');

  // Quiet crouching player far enough does NOT wake her
  const calm = stepJezAI(
    jez,
    {
      playerX: jez.x + 2.8,
      playerZ: jez.z,
      playerCrouching: true,
      playerRunning: false,
      playerMoving: true,
      playerFlashlightOn: false,
      playerInPit: false,
      playerHidingSpotId: null,
      shardsFound: 0,
      speedMultiplier: 1.0,
    },
    0.1
  );
  assert.equal(calm.justWoke, false);
  assert.equal(jez.state, 'sleep');

  // Sprinting close wakes her immediately
  const wake = stepJezAI(
    jez,
    {
      playerX: jez.x + 3.0,
      playerZ: jez.z,
      playerCrouching: false,
      playerRunning: true,
      playerMoving: true,
      playerFlashlightOn: true,
      playerInPit: false,
      playerHidingSpotId: null,
      shardsFound: 0,
      speedMultiplier: 1.0,
    },
    0.1
  );
  assert.equal(wake.justWoke, true);
  assert.equal(jez.state, 'investigate');

  // Solid wall blocks line of sight between Hall 15 and closed room
  assert.equal(hasLineOfSight(gridToWorld(4, 21).x, gridToWorld(4, 21).z, gridToWorld(17, 11).x, gridToWorld(17, 11).z), false);

  // Peeking with flashlight ON gets player caught; OFF keeps them safe
  const spot = TASH_HIDING_SPOTS[0];
  jez.state = 'peek';
  jez.peekSpotId = spot.id;
  jez.peekCheckDuration = 3.0;
  jez.stateTimer = 1.0;

  const safeHide = stepJezAI(
    jez,
    {
      playerX: spot.x,
      playerZ: spot.z,
      playerCrouching: true,
      playerRunning: false,
      playerMoving: false,
      playerFlashlightOn: false,
      playerInPit: false,
      playerHidingSpotId: spot.id,
      hidingSpotX: spot.x,
      hidingSpotZ: spot.z,
      shardsFound: 0,
      speedMultiplier: 1.0,
    },
    0.1
  );
  assert.equal(safeHide.caughtPlayer, false);

  const litHide = stepJezAI(
    jez,
    {
      playerX: spot.x,
      playerZ: spot.z,
      playerCrouching: true,
      playerRunning: false,
      playerMoving: false,
      playerFlashlightOn: true,
      playerInPit: false,
      playerHidingSpotId: spot.id,
      hidingSpotX: spot.x,
      hidingSpotZ: spot.z,
      shardsFound: 0,
      speedMultiplier: 1.0,
    },
    0.1
  );
  assert.equal(litHide.caughtPlayer, true);
});

test('stealing belt shard pauses Jez sleep timer and chasing lets her duck under low cell doorways at 0 shards', () => {
  const jez = createInitialJezState(true);
  jez.stateTimer = 0.25;

  // Holding E quietly beside her keeps her asleep instead of timing out mid-grab
  for (let i = 0; i < 6; i++) {
    const res = stepJezAI(
      jez,
      {
        playerX: jez.x + 1.8,
        playerZ: jez.z,
        playerCrouching: false,
        playerRunning: false,
        playerMoving: false,
        playerFlashlightOn: false,
        playerInPit: false,
        playerHidingSpotId: null,
        playerStealingBelt: true,
        shardsFound: 0,
        speedMultiplier: 1.0,
      },
      0.1
    );
    assert.equal(res.justWoke, false);
    assert.equal(jez.state, 'sleep');
  }
  assert.ok(jez.stateTimer >= 0.24, 'Sleep countdown must stay paused while stealing belt shard');

  // When actively chasing at 0 shards, Jez must path through low cell doorways toward player in cell 6
  const cell6 = gridToWorld(12, 21);
  const corr = gridToWorld(12, 24);
  jez.x = corr.x;
  jez.z = corr.z;
  jez.state = 'chase';
  jez.stateTimer = 10;
  jez.path = [];

  stepJezAI(
    jez,
    {
      playerX: cell6.x,
      playerZ: cell6.z,
      playerCrouching: true,
      playerRunning: false,
      playerMoving: false,
      playerFlashlightOn: false,
      playerInPit: false,
      playerHidingSpotId: null,
      shardsFound: 0,
      speedMultiplier: 1.0,
    },
    0.1
  );
  assert.ok(jez.path.length > 0, 'Jez must compute a path through the low doorway while chasing');
});

