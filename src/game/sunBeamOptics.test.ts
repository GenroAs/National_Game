import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSunDriftRad,
  traceCaveSunbeam,
} from './sunBeamOptics';
import {
  UNIFIED_COLS,
  UNIFIED_CRYSTAL,
  UNIFIED_PILLARS,
  UNIFIED_ROWS,
  UNIFIED_SPAWN,
  UNIFIED_SUN_SOURCE,
  UNIFIED_WALLS,
  createUnifiedMirrors,
  getUnifiedOverviewCamera,
  isWalkableTile,
  resolveUnifiedMove,
  worldToGrid,
} from './sulaimanUnifiedMap';

test('unified cave map has 100% reachable walkable tiles from the south entry', () => {
  const sg = worldToGrid(UNIFIED_SPAWN.x, UNIFIED_SPAWN.z);
  const visited = new Set<string>([`${sg.col},${sg.row}`]);
  const queue: Array<[number, number]> = [[sg.col, sg.row]];
  let head = 0;
  while (head < queue.length) {
    const [c, r] = queue[head++];
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      const key = `${nc},${nr}`;
      if (!visited.has(key) && isWalkableTile(nc, nr)) {
        visited.add(key);
        queue.push([nc, nr]);
      }
    }
  }
  let openCount = 0;
  for (let r = 0; r < UNIFIED_ROWS; r++) {
    for (let c = 0; c < UNIFIED_COLS; c++) {
      if (isWalkableTile(c, r)) openCount++;
    }
  }
  assert.equal(visited.size, openCount, `Expected all ${openCount} open tiles reachable, got ${visited.size}`);
});

test('5 bronze mirrors solve the unified cave map and fire the overhead crystal beam straight down into the pit', () => {
  const mirrors = createUnifiedMirrors();
  assert.equal(mirrors.length, 5);

  // Initial state: misaligned — hits m1, splashes wall, does NOT trigger crystal yet
  const initTrace = traceCaveSunbeam({
    sourceX: UNIFIED_SUN_SOURCE.x,
    sourceY: UNIFIED_SUN_SOURCE.y,
    sourceZ: UNIFIED_SUN_SOURCE.z,
    entryTargetX: mirrors[0].x,
    entryTargetY: mirrors[0].y,
    entryTargetZ: mirrors[0].z,
    mirrors,
    crystal: UNIFIED_CRYSTAL,
    walls: UNIFIED_WALLS,
    pillars: UNIFIED_PILLARS,
    sunDriftRad: 0,
    maxBounces: 10,
    maxDist: 48,
  });
  assert.equal(initTrace.crystalHit, false);
  assert.ok(initTrace.hitMirrorIds.includes('m1'));

  // Solved state: hits m1 -> m2 -> m3 -> m4 -> m5 -> overhead crystal -> downward pit_petrify shaft!
  for (const m of mirrors) m.yaw = m.idealYaw;
  const solved = traceCaveSunbeam({
    sourceX: UNIFIED_SUN_SOURCE.x,
    sourceY: UNIFIED_SUN_SOURCE.y,
    sourceZ: UNIFIED_SUN_SOURCE.z,
    entryTargetX: mirrors[0].x,
    entryTargetY: mirrors[0].y,
    entryTargetZ: mirrors[0].z,
    mirrors,
    crystal: UNIFIED_CRYSTAL,
    walls: UNIFIED_WALLS,
    pillars: UNIFIED_PILLARS,
    sunDriftRad: 0,
    maxBounces: 10,
    maxDist: 48,
  });
  assert.equal(solved.crystalHit, true, 'All 5 mirrors must ignite the overhead crystal');
  assert.deepEqual(solved.hitMirrorIds, ['m1', 'm2', 'm3', 'm4', 'm5']);

  const toCrystal = solved.segments[solved.segments.length - 2];
  const downBlast = solved.segments[solved.segments.length - 1];
  assert.equal(toCrystal.hitKind, 'crystal');
  assert.equal(downBlast.hitKind, 'pit_petrify');
  assert.ok(toCrystal.toY > 4.5, 'Beam must climb up to the suspended overhead crystal');
  assert.ok(downBlast.fromY > 4.5 && downBlast.toY <= 0, 'Crystal must shoot light straight down into the pit');
  assert.equal(downBlast.fromX, UNIFIED_CRYSTAL.x);
  assert.equal(downBlast.toX, UNIFIED_CRYSTAL.x);
});

test('unified cave optics stay exact with zero auto-aim snapping and miss past mirror edge', () => {
  const mirrors = createUnifiedMirrors();
  for (const m of mirrors) m.yaw = m.idealYaw;

  // Small tilt on m1 (+0.006 rad) creates measurable off-center grazing hit across the long 31m east corridor
  mirrors[0].yaw = mirrors[0].idealYaw + 0.006;
  const graze = traceCaveSunbeam({
    sourceX: UNIFIED_SUN_SOURCE.x,
    sourceY: UNIFIED_SUN_SOURCE.y,
    sourceZ: UNIFIED_SUN_SOURCE.z,
    entryTargetX: mirrors[0].x,
    entryTargetY: mirrors[0].y,
    entryTargetZ: mirrors[0].z,
    mirrors,
    crystal: UNIFIED_CRYSTAL,
    walls: UNIFIED_WALLS,
    pillars: UNIFIED_PILLARS,
    sunDriftRad: 0,
    maxBounces: 10,
    maxDist: 48,
  });
  const g1 = graze.segments[1];
  assert.equal(g1.hitId, 'm2');
  const offCenterM2 = Math.hypot(g1.toX - mirrors[1].x, g1.toZ - mirrors[1].z);
  assert.ok(offCenterM2 > 0.25, `Expected off-center hit on m2 without snapping, got ${offCenterM2.toFixed(3)}m`);

  // Larger tilt (+0.03 rad) misses m2 completely — zero auto-aim magnet
  mirrors[0].yaw = mirrors[0].idealYaw + 0.03;
  const miss = traceCaveSunbeam({
    sourceX: UNIFIED_SUN_SOURCE.x,
    sourceY: UNIFIED_SUN_SOURCE.y,
    sourceZ: UNIFIED_SUN_SOURCE.z,
    entryTargetX: mirrors[0].x,
    entryTargetY: mirrors[0].y,
    entryTargetZ: mirrors[0].z,
    mirrors,
    crystal: UNIFIED_CRYSTAL,
    walls: UNIFIED_WALLS,
    pillars: UNIFIED_PILLARS,
    sunDriftRad: 0,
    maxBounces: 10,
    maxDist: 48,
  });
  assert.equal(miss.hitMirrorIds.includes('m2'), false);
});

test('all unified overview cameras sit inside walkable tiles and collision prevents entering solid rock', () => {
  const mirrors = createUnifiedMirrors();
  for (const m of mirrors) {
    const ov = getUnifiedOverviewCamera(m.id);
    const g = worldToGrid(ov.pos.x, ov.pos.z);
    assert.ok(isWalkableTile(g.col, g.row), `${m.id} overview cam sits in rock tile (${g.col},${g.row})`);

    const push = resolveUnifiedMove(m.x, m.z + 1.1, 0, -1.0, mirrors);
    assert.ok(Math.hypot(push.x - m.x, push.z - m.z) >= 0.85, `${m.id} stand clipping`);
  }

  // Push straight north from south entry wall edge
  let x = UNIFIED_SPAWN.x;
  let z = UNIFIED_SPAWN.z;
  for (let i = 0; i < 30; i++) {
    const p = resolveUnifiedMove(x, z, 0, 0.3, mirrors);
    x = p.x;
    z = p.z;
  }
  const gc = worldToGrid(x, z);
  assert.ok(isWalkableTile(gc.col, gc.row), 'Player escaped south cave boundary into rock');
});

test('slow sun drift shifts incoming sunbeam continuously over time', () => {
  assert.equal(getSunDriftRad(0), 0);
  assert.ok(getSunDriftRad(23) > 0.04);
  assert.ok(getSunDriftRad(55) < -0.02);
});
