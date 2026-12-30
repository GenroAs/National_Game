import {
  CavePillarObstacle,
  CaveWallSegment,
  CrystalTargetConfig,
  MirrorConfig,
  computeIdealMirrorYaw,
} from './sunBeamOptics';

export const UNIFIED_COLS = 24;
export const UNIFIED_ROWS = 28;
export const UNIFIED_CELL = 1.55;
export const UNIFIED_PLAYER_RADIUS = 0.36;
export const UNIFIED_WALK_SPEED = 3.25;
export const UNIFIED_RUN_SPEED = 5.4;
export const UNIFIED_CROUCH_SPEED = 1.7;
export const UNIFIED_MIRROR_RADIUS = 0.56;
export const UNIFIED_MIRROR_STAND_RADIUS = 0.54;
export const UNIFIED_BEAM_HEIGHT = 1.56;

export type TileKind = 'rock' | 'floor' | 'pit' | 'stairs' | 'pool' | 'entry';

export interface UnifiedOverviewCamera {
  pos: { x: number; y: number; z: number };
  look: { x: number; y: number; z: number };
}

export interface UnifiedRoomDef {
  id: string;
  nameRu: string;
  nameKy: string;
  c1: number;
  r1: number;
  c2: number;
  r2: number;
}

export interface UnifiedPropDef {
  kind:
    | 'cage'
    | 'table'
    | 'bed'
    | 'campfire'
    | 'brazier'
    | 'barrel'
    | 'crate'
    | 'hoard'
    | 'alcove_nook'
    | 'slab';
  x: number;
  z: number;
  rotY?: number;
  scale?: number;
}

/** Convert grid (col, row) center to world (x, z) meters */
export function gridToWorld(col: number, row: number): { x: number; z: number } {
  return {
    x: (col - (UNIFIED_COLS - 1) * 0.5) * UNIFIED_CELL,
    z: (row - (UNIFIED_ROWS - 1) * 0.5) * UNIFIED_CELL,
  };
}

/** Convert world (x, z) meters to integer grid (col, row) */
export function worldToGrid(x: number, z: number): { col: number; row: number } {
  return {
    col: Math.round(x / UNIFIED_CELL + (UNIFIED_COLS - 1) * 0.5),
    row: Math.round(z / UNIFIED_CELL + (UNIFIED_ROWS - 1) * 0.5),
  };
}

// 24 columns x 28 rows unified cavern layout inspired by the attached Crossland cave map:
// '#' rock mass | '.' stone floor | 'P' central pit arena | 'W' NW wooden steps | '~' shallow pool | 'E' south entry
const RAW_MAP: readonly string[] = [
  '########################', // 0
  '#.####...####..........#', // 1  NW grotto & North Hoard hall
  '#......#...............#', // 2  SUN(2,2) -> North Hoard -> M1(19,2)
  '#.....##...............#', // 3  wide North Hoard passage
  '#.##..##..#####..###...#', // 4  inner rock island separating North corridor
  '#.#W..##..#...#..#.#...#', // 5  NW wooden stairs & Inner Lair nook (10..14,5..6)
  '#.#W..##..#...#..###...#', // 6
  '#.##..##..###.######...#', // 7  Inner Lair doorway down to Central Arena
  '#..#..##....#..........#', // 8
  '#...#....#..PPPP..#....#', // 9  Upper rim of Central Arena
  '#..#..#..#.PPPPPP.#.#..#', // 10 West Cage Hall opens cleanly to Central Pit!
  '#..#..#..#.PPPPPP......#', // 11
  '#........#.PPPPPP.#.#..#', // 12 Central Pit center (col 12, row 12)
  '#..#..#..#.PPPPPP.#.#..#', // 13
  '#..####..#..PPPP..#.#..#', // 14
  '#..#..#.....####..#.#..#', // 15 South rim of Central Arena — M5(12,15) aims UP at Crystal!
  '#..#..#..#........#.#..#', // 16 South-West winding corridor & pillars
  '#..#..######..#####.#..#', // 17
  '#..#........##......#..#', // 18
  '#..#..####..##..###.#..#', // 19
  '#..#..#..#..##..#.#.#..#', // 20
  '#..#..#..#......#.#.#..#', // 21 South Campfire Hub & SE Tables Hall
  '#..#..#..#......#.#.#..#', // 22 M3(4,22) <-------- M2(19,22)
  '#..#..#..#......#.#.#..#', // 23
  '#..#..###..####..##.#..#', // 24 Entry storage nook & SW kitchen alcove
  '#..#.......#..#........#', // 25
  '#..####....#..#...####.#', // 26
  '########EE##############', // 27 South Entry tunnel (col 8..9)
];

// Clean programmatic carving guarantees every corridor, archway & optical line of sight is 100% open & readable!
function buildTileGrid(): TileKind[][] {
  const grid: TileKind[][] = [];
  for (let r = 0; r < UNIFIED_ROWS; r++) {
    const row: TileKind[] = [];
    for (let c = 0; c < UNIFIED_COLS; c++) {
      const ch = RAW_MAP[r]?.[c] ?? '#';
      if (ch === '#') row.push('rock');
      else if (ch === 'P') row.push('pit');
      else if (ch === 'W') row.push('stairs');
      else if (ch === '~') row.push('pool');
      else if (ch === 'E') row.push('entry');
      else row.push('floor');
    }
    grid.push(row);
  }

  const fill = (c1: number, r1: number, c2: number, r2: number, kind: TileKind = 'floor') => {
    for (let r = Math.max(1, r1); r <= Math.min(UNIFIED_ROWS - 2, r2); r++) {
      for (let c = Math.max(1, c1); c <= Math.min(UNIFIED_COLS - 2, c2); c++) {
        grid[r][c] = kind;
      }
    }
  };
  const rock = (c1: number, r1: number, c2: number, r2: number) => {
    for (let r = Math.max(0, r1); r <= Math.min(UNIFIED_ROWS - 1, r2); r++) {
      for (let c = Math.max(0, c1); c <= Math.min(UNIFIED_COLS - 1, c2); c++) {
        grid[r][c] = 'rock';
      }
    }
  };

  // Start clean solid rock canvas for crystal-clear cave proportions matching the Crossland map!
  rock(0, 0, UNIFIED_COLS - 1, UNIFIED_ROWS - 1);

  // 1) NW Glowing Sky-Crack Grotto (top-left blue shrine room in reference image)
  fill(1, 1, 4, 4, 'floor');
  // Wooden steps descending south into West Cage Hall
  fill(2, 5, 3, 7, 'stairs');

  // 2) North Hoard Hall & NE Treasure Chamber (beam SUN(2,2) -> M1(19,2) runs cleanly along row 2!)
  fill(1, 1, 21, 3, 'floor');
  fill(11, 1, 15, 4, 'floor'); // wide hoard alcove
  fill(17, 1, 21, 6, 'floor'); // NE treasure & ledger room

  // 3) Inner Lair Nook (tucked above the Central Arena, sneaky hiding bypass!)
  fill(8, 5, 11, 7, 'floor');
  fill(11, 4, 12, 5, 'floor'); // doorway north to Hoard Hall
  fill(9, 7, 10, 8, 'floor');  // doorway south into Central Arena

  // 4) East Corridor (beam M1(19,2) -> M2(19,22) runs straight south along col 19!)
  fill(18, 2, 20, 23, 'floor');
  // East passage opening west into Central Arena (row 11..13)
  fill(15, 10, 19, 13, 'floor');

  // 5) SE Sleeping & Tables Hall (bottom-right)
  fill(15, 18, 21, 25, 'floor');
  // Small rock divider column inside SE hall for cover without blocking row 22 beam!
  rock(16, 18, 17, 20);
  // Wide sleeping alcove south-east
  fill(15, 23, 21, 25, 'floor');

  // 6) South Campfire Hub & South Entry Corridor (beam M2(19,22) -> M3(4,22) runs straight west along row 22!)
  fill(3, 21, 20, 23, 'floor');
  fill(7, 17, 13, 23, 'floor'); // wide warm campfire hub
  fill(7, 24, 10, 26, 'floor'); // south entry vestibule
  // Entry opening on south edge (row 27)
  grid[27][8] = 'entry';
  grid[27][9] = 'entry';
  // Entry storage alcove tucked right of entry (SE side nook)
  fill(11, 24, 13, 26, 'floor');
  // Small rock pillar between entry & storage alcove
  rock(11, 24, 11, 24);

  // 7) SW Butcher/Kitchen Alcove (far bottom-left tucked nook in reference image)
  fill(1, 20, 2, 25, 'floor');
  fill(2, 21, 4, 23, 'floor'); // joins SW corner near M3(4,22)

  // 8) West Winding Corridor (beam M3(4,22) -> M4(4,11) runs straight north along col 4!)
  fill(3, 8, 5, 23, 'floor');

  // 9) West Cage / Prison Hall (middle-left barred cages room in reference image!)
  fill(2, 8, 8, 14, 'floor');
  // Wide dramatic archway east from West Cage Hall into the Central Arena
  fill(7, 10, 10, 14, 'floor');

  // 10) Grand Central Arena — «Чрево Дөө» (oval pit chamber centered at col 12, row 12!)
  fill(8, 8, 16, 16, 'floor');
  // Round corners organically to look like a sculpted cavern
  rock(8, 8, 8, 8);
  rock(16, 8, 16, 8);
  rock(8, 16, 8, 16);
  rock(16, 16, 16, 16);

  // Lower sunken stone pit floor directly beneath the suspended overhead crystal!
  for (let r = 10; r <= 14; r++) {
    for (let c = 10; c <= 14; c++) {
      const dist = Math.hypot(c - 12, r - 12);
      if (dist <= 2.25) {
        grid[r][c] = 'pit';
      }
    }
  }

  // Southern rim corridor connecting Campfire Hub up to M5(12,15) in the Central Arena!
  fill(11, 15, 13, 18, 'floor');

  // Decorative damp subterranean mineral pools (walkable shallow water)
  grid[1][2] = 'pool';
  grid[25][2] = 'pool';
  grid[18][19] = 'pool';

  // Ensure exact open optical sightlines for every beam segment + extra breathing room around every mirror!
  fill(2, 2, 19, 2, 'floor'); // SUN(2,2) -> M1(19,2)
  fill(19, 2, 19, 22, 'floor'); // M1(19,2) -> M2(19,22)
  fill(4, 22, 19, 22, 'floor'); // M2(19,22) -> M3(4,22)
  fill(4, 11, 4, 22, 'floor'); // M3(4,22) -> M4(4,11)
  // Diagonal M4(4,11) -> M5(12,15): keep wide clear corridor through West archway!
  fill(4, 11, 9, 13, 'floor');
  fill(8, 12, 12, 15, 'floor');
  // M5(12,15) -> Crystal(12,12): keep straight north clear over the pit center!
  grid[15][12] = 'floor';
  grid[14][12] = 'pit';
  grid[13][12] = 'pit';
  grid[12][12] = 'pit';

  return grid;
}

export const UNIFIED_GRID: TileKind[][] = buildTileGrid();

export function isWalkableTile(col: number, row: number): boolean {
  if (col < 0 || col >= UNIFIED_COLS || row < 0 || row >= UNIFIED_ROWS) return false;
  return UNIFIED_GRID[row][col] !== 'rock';
}

/** Build merged axis-aligned wall segments for ray-tracing & collision on exposed rock faces only */
function buildWallSegments(): readonly CaveWallSegment[] {
  const segs: CaveWallSegment[] = [];
  const half = UNIFIED_CELL * 0.5;
  for (let r = 0; r < UNIFIED_ROWS; r++) {
    for (let c = 0; c < UNIFIED_COLS; c++) {
      if (UNIFIED_GRID[r][c] === 'rock') continue;
      const { x, z } = gridToWorld(c, r);
      // North face (-Z)
      if (!isWalkableTile(c, r - 1)) {
        segs.push({ x1: x - half, z1: z - half, x2: x + half, z2: z - half });
      }
      // South face (+Z)
      if (!isWalkableTile(c, r + 1)) {
        segs.push({ x1: x + half, z1: z + half, x2: x - half, z2: z + half });
      }
      // West face (-X)
      if (!isWalkableTile(c - 1, r)) {
        segs.push({ x1: x - half, z1: z + half, x2: x - half, z2: z - half });
      }
      // East face (+X)
      if (!isWalkableTile(c + 1, r)) {
        segs.push({ x1: x + half, z1: z - half, x2: x + half, z2: z + half });
      }
    }
  }
  return segs;
}

export const UNIFIED_WALLS: readonly CaveWallSegment[] = buildWallSegments();

// Solid limestone rock pillars framing cavern halls (strictly clear of all 6 beam segments & mirror overview cameras!)
export const UNIFIED_PILLARS: readonly CavePillarObstacle[] = (() => {
  const specs: Array<[number, number, number]> = [
    [13.4, 3.8, 0.52], // North Hoard Hall edge
    [17.6, 5.2, 0.48], // NE Treasure alcove corner
    [9.4, 19.2, 0.52], // South Campfire west edge
    [18.2, 16.0, 0.42], // East gallery corner
    [6.6, 9.0, 0.45], // West Cage north edge
  ];
  return specs.map(([c, r, radius]) => {
    const p = gridToWorld(c, r);
    return { x: p.x, z: p.z, radius };
  });
})();

// Named zones matching the attached reference cave map
export const UNIFIED_ROOMS: readonly UnifiedRoomDef[] = [
  { id: 'nw_grotto', nameRu: 'Грот небесной трещины', nameKy: 'Асман жаракасы үңкүрү', c1: 1, r1: 1, c2: 4, r2: 7 },
  { id: 'north_hoard', nameRu: 'Северный зал сокровищ', nameKy: 'Түндүк кенч залы', c1: 5, r1: 1, c2: 16, r2: 4 },
  { id: 'ne_treasure', nameRu: 'Восточная кладовая', nameKy: 'Чыгыш кампасы', c1: 17, r1: 1, c2: 21, r2: 6 },
  { id: 'inner_lair', nameRu: 'Тайная берлога', nameKy: 'Жашыруун үңкүрчө', c1: 8, r1: 4, c2: 12, r2: 8 },
  { id: 'central_pit', nameRu: 'Центральная яма — Чрево Дөө', nameKy: 'Борбордук ороо — Дөө ордосу', c1: 8, r1: 8, c2: 16, r2: 16 },
  { id: 'west_cages', nameRu: 'Западная тюрьма с клетками', nameKy: 'Батыш капас залы', c1: 2, r1: 8, c2: 7, r2: 15 },
  { id: 'east_corridor', nameRu: 'Восточный ход', nameKy: 'Чыгыш өткөөл', c1: 17, r1: 7, c2: 21, r2: 17 },
  { id: 'se_tables', nameRu: 'Зал столов и ночлега', nameKy: 'Дасторкон жана түнөө залы', c1: 15, r1: 18, c2: 21, r2: 25 },
  { id: 'sw_kitchen', nameRu: 'Очажная ниша', nameKy: 'Очок коңулу', c1: 1, r1: 19, c2: 5, r2: 25 },
  { id: 'west_tunnel', nameRu: 'Западный коридор', nameKy: 'Батыш коридор', c1: 2, r1: 15, c2: 6, r2: 21 },
  { id: 'campfire_hub', nameRu: 'Южный зал у костра', nameKy: 'Түштүк от залы', c1: 6, r1: 17, c2: 14, r2: 23 },
  { id: 'entry_hall', nameRu: 'Входной тоннель', nameKy: 'Кирүү өткөөлү', c1: 7, r1: 24, c2: 13, r2: 27 },
];

export function getUnifiedRoomAt(x: number, z: number): UnifiedRoomDef {
  const { col, row } = worldToGrid(x, z);
  for (const rm of UNIFIED_ROOMS) {
    if (col >= rm.c1 && col <= rm.c2 && row >= rm.r1 && row <= rm.r2) return rm;
  }
  return UNIFIED_ROOMS[UNIFIED_ROOMS.length - 1];
}

// High vaulted glowing blue-gold sky-crack in the NW grotto (exact top-left corner of attached map!)
const sunPos = gridToWorld(2, 2);
export const UNIFIED_SUN_SOURCE = {
  x: sunPos.x,
  y: 4.8,
  z: sunPos.z,
};

// Player enters from the green-lit South Entry Tunnel looking north toward the Campfire Hub!
const spawnPos = gridToWorld(8.5, 25.5);
export const UNIFIED_SPAWN = {
  x: spawnPos.x,
  z: spawnPos.z,
  yaw: 0.0,
};

// Central Overhead Hanging Crystal above the Pit Arena (col 12, row 12)
// When the final beam strikes it, a blazing vertical beam shoots STRAIGHT DOWN onto the pit floor to petrify Döö!
const crystalPos = gridToWorld(12, 12);
export const UNIFIED_CRYSTAL: CrystalTargetConfig = {
  id: 'central_crystal',
  x: crystalPos.x,
  y: 4.95,
  z: crystalPos.z,
  floorY: -0.35, // sunken pit floor directly beneath the suspended crystal!
  radius: 0.72,
};

// 5 bronze mirrors forming one continuous uninterrupted beam loop through every wing of the cave map!
// SUN(2,2) -> M1(19,2) -> M2(19,22) -> M3(4,22) -> M4(4,11) -> M5(12,15) -> OVERHEAD CRYSTAL(12,12)
const MIRROR_SPECS: ReadonlyArray<{
  id: string;
  labelRu: string;
  labelKy: string;
  col: number;
  row: number;
  initOffset: number;
}> = [
  { id: 'm1', labelRu: 'Зеркало I · Северо-Восток', labelKy: 'I күзгү · Түндүк-Чыгыш', col: 19, row: 2, initOffset: 0.42 },
  { id: 'm2', labelRu: 'Зеркало II · Юго-Восток', labelKy: 'II күзгү · Түштүк-Чыгыш', col: 19, row: 22, initOffset: -0.46 },
  { id: 'm3', labelRu: 'Зеркало III · Юго-Запад', labelKy: 'III күзгү · Түштүк-Батыш', col: 4, row: 22, initOffset: 0.48 },
  { id: 'm4', labelRu: 'Зеркало IV · Тюрьма', labelKy: 'IV күзгү · Капас залы', col: 4, row: 11, initOffset: -0.44 },
  { id: 'm5', labelRu: 'Зеркало V · Кристалл', labelKy: 'V күзгү · Кристалл', col: 12, row: 15, initOffset: 0.50 },
];

export function createUnifiedMirrors(): MirrorConfig[] {
  const result: MirrorConfig[] = [];
  for (let i = 0; i < MIRROR_SPECS.length; i++) {
    const cur = MIRROR_SPECS[i];
    const curW = gridToWorld(cur.col, cur.row);
    const prev = i === 0 ? UNIFIED_SUN_SOURCE : gridToWorld(MIRROR_SPECS[i - 1].col, MIRROR_SPECS[i - 1].row);
    const next = i < MIRROR_SPECS.length - 1
      ? gridToWorld(MIRROR_SPECS[i + 1].col, MIRROR_SPECS[i + 1].row)
      : { x: UNIFIED_CRYSTAL.x, z: UNIFIED_CRYSTAL.z };
    const inDir = { x: curW.x - prev.x, z: curW.z - prev.z };
    const outDir = { x: next.x - curW.x, z: next.z - curW.z };
    const ideal = computeIdealMirrorYaw(inDir, outDir);
    result.push({
      id: cur.id,
      labelRu: cur.labelRu,
      labelKy: cur.labelKy,
      x: curW.x,
      y: UNIFIED_BEAM_HEIGHT,
      z: curW.z,
      yaw: ideal + cur.initOffset,
      initialYaw: ideal + cur.initOffset,
      idealYaw: ideal,
      radius: UNIFIED_MIRROR_RADIUS,
      minYaw: ideal - 1.3,
      maxYaw: ideal + 1.3,
    });
  }
  return result;
}

/** Steady elevated 3rd-person overview cameras framing each mirror AND the corridor where its beam travels (well below vault ceiling!) */
export function getUnifiedOverviewCamera(mirrorId: string): UnifiedOverviewCamera {
  switch (mirrorId) {
    case 'm1': {
      const p = gridToWorld(19.5, 1.5);
      const l = gridToWorld(19.0, 9.5);
      return { pos: { x: p.x, y: 3.45, z: p.z }, look: { x: l.x, y: 1.5, z: l.z } };
    }
    case 'm2': {
      const p = gridToWorld(19.6, 22.6);
      const l = gridToWorld(12.0, 22.0);
      return { pos: { x: p.x, y: 3.45, z: p.z }, look: { x: l.x, y: 1.5, z: l.z } };
    }
    case 'm3': {
      const p = gridToWorld(3.4, 22.6);
      const l = gridToWorld(4.0, 15.0);
      return { pos: { x: p.x, y: 3.45, z: p.z }, look: { x: l.x, y: 1.5, z: l.z } };
    }
    case 'm4': {
      const p = gridToWorld(3.4, 10.7);
      const l = gridToWorld(10.0, 13.8);
      return { pos: { x: p.x, y: 3.55, z: p.z }, look: { x: l.x, y: 1.55, z: l.z } };
    }
    case 'm5':
    default: {
      const p = gridToWorld(12.0, 16.4);
      const l = gridToWorld(12.0, 12.0);
      return { pos: { x: p.x, y: 3.85, z: p.z }, look: { x: l.x, y: 3.05, z: l.z } };
    }
  }
}

// Hand-placed storytelling props matching the user's attached Crossland cave map
export const UNIFIED_PROPS: readonly UnifiedPropDef[] = (() => {
  const gp = (c: number, r: number, kind: UnifiedPropDef['kind'], rotY = 0, scale = 1): UnifiedPropDef => {
    const p = gridToWorld(c, r);
    return { kind, x: p.x, z: p.z, rotY, scale };
  };
  return [
    // Warm flickering wall braziers along key chambers & mirror pedestals (matching map's glowing orange torches!)
    gp(2.5, 3.8, 'brazier'),
    gp(9.5, 1.4, 'brazier'),
    gp(18.1, 2.8, 'brazier'),
    gp(19.9, 11.8, 'brazier'),
    gp(18.1, 21.0, 'brazier'),
    gp(12.0, 21.2, 'campfire'),
    gp(5.0, 21.1, 'brazier'),
    gp(2.8, 12.8, 'brazier'),
    gp(9.2, 9.2, 'brazier'),
    gp(14.8, 9.2, 'brazier'),
    gp(9.2, 14.8, 'brazier'),
    gp(14.8, 14.8, 'brazier'),
    gp(1.6, 23.0, 'campfire'),
    gp(9.6, 5.8, 'brazier'),
    gp(12.4, 25.0, 'brazier'),

    // West Prison / Cage Hall iron-barred cages (exact match to left center room!)
    gp(5.2, 8.6, 'cage', 0),
    gp(6.8, 8.6, 'cage', 0),
    gp(6.2, 13.8, 'cage', Math.PI),

    // North Hoard Hall treasure pile
    gp(12.5, 1.5, 'hoard', 0.2, 1.2),
    gp(14.2, 1.7, 'hoard', -0.4, 0.9),

    // NE Ledger & Treasure room tables/crates
    gp(20.4, 4.2, 'table', Math.PI * 0.5),
    gp(17.5, 3.6, 'crate'),
    gp(20.6, 5.5, 'barrel'),

    // Inner Lair bed
    gp(9.4, 5.6, 'bed', 0),

    // SE Dining & Sleeping Hall tables/barrels/beds
    gp(20.4, 19.6, 'table', 0.2),
    gp(18.6, 24.4, 'bed', Math.PI * 0.5),
    gp(20.0, 24.4, 'bed', Math.PI * 0.5),
    gp(16.2, 24.4, 'barrel'),

    // Entry storage alcove crates/barrels
    gp(12.5, 25.6, 'crate'),
    gp(11.6, 25.6, 'barrel'),

    // Central Arena slab benches ringing the pit (exact match to reference map!)
    gp(10.0, 9.5, 'slab', Math.PI * 0.25),
    gp(14.0, 9.5, 'slab', -Math.PI * 0.25),
    gp(10.0, 14.5, 'slab', -Math.PI * 0.25),
    gp(14.0, 14.5, 'slab', Math.PI * 0.25),
  ];
})();

function pushOutOfCircle(
  px: number,
  pz: number,
  playerR: number,
  cx: number,
  cz: number,
  obsR: number
): { x: number; z: number } {
  const minD = playerR + obsR;
  const dx = px - cx;
  const dz = pz - cz;
  const dSq = dx * dx + dz * dz;
  if (dSq >= minD * minD) return { x: px, z: pz };
  const d = Math.sqrt(dSq) || 1e-5;
  return { x: cx + (dx / d) * minD, z: cz + (dz / d) * minD };
}

function pushOutOfSegment(
  px: number,
  pz: number,
  r: number,
  w: CaveWallSegment
): { x: number; z: number } {
  const vx = w.x2 - w.x1;
  const vz = w.z2 - w.z1;
  const lenSq = vx * vx + vz * vz || 1;
  const t = Math.max(0, Math.min(1, ((px - w.x1) * vx + (pz - w.z1) * vz) / lenSq));
  const cx = w.x1 + vx * t;
  const cz = w.z1 + vz * t;
  const dx = px - cx;
  const dz = pz - cz;
  const dSq = dx * dx + dz * dz;
  if (dSq >= r * r) return { x: px, z: pz };
  const d = Math.sqrt(dSq);
  if (d < 1e-5) {
    // Push toward the center of the current walkable cell
    const g = worldToGrid(px, pz);
    const wc = gridToWorld(g.col, g.row);
    const cl = Math.hypot(wc.x - cx, wc.z - cz) || 1;
    return { x: cx + ((wc.x - cx) / cl) * r, z: cz + ((wc.z - cz) / cl) * r };
  }
  return { x: cx + (dx / d) * r, z: cz + (dz / d) * r };
}

export function resolveUnifiedMove(
  prevX: number,
  prevZ: number,
  dx: number,
  dz: number,
  mirrors: ReadonlyArray<MirrorConfig>
): { x: number; z: number } {
  let x = prevX + dx;
  let z = prevZ + dz;

  for (let pass = 0; pass < 2; pass++) {
    // Check nearby wall segments via cell lookup (fast & exact)
    const gc = worldToGrid(x, z);
    const half = UNIFIED_CELL * 0.5;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const c = gc.col + dc;
        const r = gc.row + dr;
        if (!isWalkableTile(c, r)) continue;
        const cw = gridToWorld(c, r);
        if (!isWalkableTile(c, r - 1)) {
          const p = pushOutOfSegment(x, z, UNIFIED_PLAYER_RADIUS, { x1: cw.x - half, z1: cw.z - half, x2: cw.x + half, z2: cw.z - half });
          x = p.x; z = p.z;
        }
        if (!isWalkableTile(c, r + 1)) {
          const p = pushOutOfSegment(x, z, UNIFIED_PLAYER_RADIUS, { x1: cw.x + half, z1: cw.z + half, x2: cw.x - half, z2: cw.z + half });
          x = p.x; z = p.z;
        }
        if (!isWalkableTile(c - 1, r)) {
          const p = pushOutOfSegment(x, z, UNIFIED_PLAYER_RADIUS, { x1: cw.x - half, z1: cw.z + half, x2: cw.x - half, z2: cw.z - half });
          x = p.x; z = p.z;
        }
        if (!isWalkableTile(c + 1, r)) {
          const p = pushOutOfSegment(x, z, UNIFIED_PLAYER_RADIUS, { x1: cw.x + half, z1: cw.z - half, x2: cw.x + half, z2: cw.z + half });
          x = p.x; z = p.z;
        }
      }
    }

    // Hard safety fallback: never allow stepping into a solid rock cell
    const check = worldToGrid(x, z);
    if (!isWalkableTile(check.col, check.row)) {
      x = prevX;
      z = prevZ;
    }

    // Solid rock pillars
    for (const pil of UNIFIED_PILLARS) {
      const p = pushOutOfCircle(x, z, UNIFIED_PLAYER_RADIUS, pil.x, pil.z, pil.radius);
      x = p.x;
      z = p.z;
    }

    // Solid bronze mirror stone pedestals
    for (const m of mirrors) {
      const p = pushOutOfCircle(x, z, UNIFIED_PLAYER_RADIUS, m.x, m.z, UNIFIED_MIRROR_STAND_RADIUS);
      x = p.x;
      z = p.z;
    }
  }

  return { x, z };
}
