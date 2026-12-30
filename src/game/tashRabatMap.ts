export type TashFloorType = 'stone' | 'gravel' | 'earth';

export interface TashRoomDef {
  id: string;
  number: number | null; // 1..25 matching the attached archaeological blueprint
  nameRu: string;
  nameKy: string;
  minCol: number;
  maxCol: number; // inclusive
  minRow: number;
  maxRow: number; // inclusive
  floor: TashFloorType;
  ceilingHeight: number;
  dome?: boolean;
}

export interface TashArchDef {
  col: number;
  row: number;
  axis: 'x' | 'z'; // direction player walks through the doorway
  low?: boolean; // true = low stone lintel requiring crouch (C/Ctrl) or tight duck
}

export const TASH_COLS = 35;
export const TASH_ROWS = 36;
export const TASH_CELL = 1.35; // 1 cell = 1.35m for authentic monumental stone scale
export const TASH_WALL_HEIGHT = 3.4;
export const TASH_PLAYER_RADIUS = 0.36;
export const TASH_WALK_SPEED = 2.65;
export const TASH_RUN_SPEED = 4.4;
export const TASH_CROUCH_SPEED = 1.4;
export const TASH_LOW_ARCH_HEIGHT = 1.56;
export const TASH_STD_ARCH_HEIGHT = 2.25;

// Exact blueprint room definitions (North = row 0, South Entrance = row 35, West = col 0, East = col 34)
export const TASH_ROOMS: readonly TashRoomDef[] = [
  // Main Entrance & Central Axis (I - I)
  { id: 'vestibule', number: null, nameRu: 'Вход (главная дверь)', nameKy: 'Кирүү (башкы эшик)', minCol: 16, maxCol: 18, minRow: 31, maxRow: 34, floor: 'stone', ceilingHeight: 3.4 },
  { id: 'central_corridor', number: null, nameRu: 'Центральный коридор', nameKy: 'Борбордук коридор', minCol: 16, maxCol: 18, minRow: 15, maxRow: 30, floor: 'stone', ceilingHeight: 3.4 },
  { id: 'hall_15', number: 15, nameRu: 'Большой купольный зал (очаг)', nameKy: 'Чоң күмбөздүү зал (очок)', minCol: 14, maxCol: 20, minRow: 9, maxRow: 14, floor: 'stone', ceilingHeight: 4.8, dome: true },
  { id: 'north_corridor', number: null, nameRu: 'Северный проход', nameKy: 'Түндүк өтмөк', minCol: 16, maxCol: 18, minRow: 2, maxRow: 8, floor: 'stone', ceilingHeight: 3.2 },

  // Side alcoves opening directly off Grand Domed Hall 15
  { id: 'alcove_west', number: null, nameRu: 'Западная ниша зала 15', nameKy: '15-залдын батыш бөлмөсү', minCol: 9, maxCol: 12, minRow: 11, maxRow: 12, floor: 'earth', ceilingHeight: 3.0, dome: true },
  { id: 'alcove_east', number: null, nameRu: 'Восточная ниша зала 15', nameKy: '15-залдын чыгыш бөлмөсү', minCol: 22, maxCol: 25, minRow: 11, maxRow: 12, floor: 'earth', ceilingHeight: 3.0, dome: true },

  // Upper chambers & landmarks (18, 19, 20 pit-zindan, 21, 22, 25 well)
  { id: 'room_18', number: 18, nameRu: 'Помещение 18', nameKy: 'Бөлмө 18', minCol: 9, maxCol: 12, minRow: 7, maxRow: 8, floor: 'earth', ceilingHeight: 2.9 },
  { id: 'room_19', number: 19, nameRu: 'Помещение 19', nameKy: 'Бөлмө 19', minCol: 12, maxCol: 14, minRow: 2, maxRow: 4, floor: 'earth', ceilingHeight: 3.1 },
  { id: 'pit_20', number: 20, nameRu: 'Яма-зиндан', nameKy: 'Зиндан-чуңкур', minCol: 8, maxCol: 10, minRow: 2, maxRow: 4, floor: 'earth', ceilingHeight: 3.2 },
  { id: 'room_21', number: 21, nameRu: 'Помещение 21', nameKy: 'Бөлмө 21', minCol: 20, maxCol: 23, minRow: 2, maxRow: 4, floor: 'earth', ceilingHeight: 3.0 },
  { id: 'room_22', number: 22, nameRu: 'Помещение 22', nameKy: 'Бөлмө 22', minCol: 22, maxCol: 25, minRow: 7, maxRow: 8, floor: 'earth', ceilingHeight: 2.9 },
  { id: 'well_25', number: 25, nameRu: 'Колодец', nameKy: 'Кудук', minCol: 25, maxCol: 27, minRow: 2, maxRow: 4, floor: 'earth', ceilingHeight: 3.4, dome: true },

  // Long chase galleries (17 West, 24 East) and their connectors (16, 23) — no hiding spots
  { id: 'gallery_17', number: 17, nameRu: 'Западная галерея', nameKy: 'Батыш галерея', minCol: 3, maxCol: 5, minRow: 2, maxRow: 18, floor: 'gravel', ceilingHeight: 3.2 },
  { id: 'corridor_16', number: 16, nameRu: 'Коридор 16', nameKy: 'Коридор 16', minCol: 6, maxCol: 13, minRow: 14, maxRow: 14, floor: 'gravel', ceilingHeight: 2.7 },
  { id: 'gallery_24', number: 24, nameRu: 'Восточная галерея', nameKy: 'Чыгыш галерея', minCol: 29, maxCol: 31, minRow: 2, maxRow: 14, floor: 'gravel', ceilingHeight: 3.2 },
  { id: 'corridor_23', number: 23, nameRu: 'Коридор 23', nameKy: 'Коридор 23', minCol: 21, maxCol: 28, minRow: 14, maxRow: 14, floor: 'gravel', ceilingHeight: 2.7 },

  // Side Halls (13 West, 14 East)
  { id: 'hall_13', number: 13, nameRu: 'Зал 13', nameKy: 'Зал 13', minCol: 9, maxCol: 14, minRow: 16, maxRow: 18, floor: 'earth', ceilingHeight: 3.6, dome: true },
  { id: 'hall_14', number: 14, nameRu: 'Зал 14', nameKy: 'Зал 14', minCol: 20, maxCol: 31, minRow: 16, maxRow: 18, floor: 'gravel', ceilingHeight: 3.6, dome: true },

  // West Cell Complex (1–6) + West corridor (ceiling flush at 3.4m with central corridor!)
  { id: 'west_cell_corridor', number: null, nameRu: 'Западный коридор келий', nameKy: 'Батыш келилер коридору', minCol: 4, maxCol: 15, minRow: 24, maxRow: 25, floor: 'gravel', ceilingHeight: 3.4 },
  { id: 'cell_4', number: 4, nameRu: 'Келья 4', nameKy: 'Кели 4', minCol: 3, maxCol: 5, minRow: 20, maxRow: 22, floor: 'earth', ceilingHeight: 2.7, dome: true },
  { id: 'cell_5', number: 5, nameRu: 'Келья 5', nameKy: 'Кели 5', minCol: 7, maxCol: 9, minRow: 20, maxRow: 22, floor: 'earth', ceilingHeight: 2.7, dome: true },
  { id: 'cell_6', number: 6, nameRu: 'Келья 6', nameKy: 'Кели 6', minCol: 11, maxCol: 13, minRow: 20, maxRow: 22, floor: 'earth', ceilingHeight: 2.7, dome: true },
  { id: 'cell_3', number: 3, nameRu: 'Келья 3', nameKy: 'Кели 3', minCol: 3, maxCol: 5, minRow: 27, maxRow: 29, floor: 'earth', ceilingHeight: 2.7, dome: true },
  { id: 'cell_2', number: 2, nameRu: 'Келья 2', nameKy: 'Кели 2', minCol: 7, maxCol: 10, minRow: 27, maxRow: 29, floor: 'earth', ceilingHeight: 2.7, dome: true },
  { id: 'cell_1', number: 1, nameRu: 'Келья 1', nameKy: 'Кели 1', minCol: 12, maxCol: 14, minRow: 27, maxRow: 29, floor: 'earth', ceilingHeight: 2.7, dome: true },

  // East Cell Complex (7–12) + East corridor (ceiling flush at 3.4m with central corridor!)
  { id: 'east_cell_corridor', number: null, nameRu: 'Восточный коридор келий', nameKy: 'Чыгыш келилер коридору', minCol: 19, maxCol: 30, minRow: 24, maxRow: 25, floor: 'gravel', ceilingHeight: 3.4 },
  { id: 'cell_7', number: 7, nameRu: 'Келья 7', nameKy: 'Кели 7', minCol: 21, maxCol: 23, minRow: 20, maxRow: 22, floor: 'earth', ceilingHeight: 2.7, dome: true },
  { id: 'cell_8', number: 8, nameRu: 'Келья 8', nameKy: 'Кели 8', minCol: 25, maxCol: 27, minRow: 20, maxRow: 22, floor: 'earth', ceilingHeight: 2.7, dome: true },
  { id: 'cell_9', number: 9, nameRu: 'Келья 9', nameKy: 'Кели 9', minCol: 29, maxCol: 31, minRow: 20, maxRow: 22, floor: 'earth', ceilingHeight: 2.7, dome: true },
  { id: 'cell_12', number: 12, nameRu: 'Келья 12', nameKy: 'Кели 12', minCol: 21, maxCol: 23, minRow: 27, maxRow: 29, floor: 'earth', ceilingHeight: 2.7, dome: true },
  { id: 'cell_11', number: 11, nameRu: 'Келья 11', nameKy: 'Кели 11', minCol: 25, maxCol: 27, minRow: 27, maxRow: 29, floor: 'earth', ceilingHeight: 2.7, dome: true },
  { id: 'cell_10', number: 10, nameRu: 'Келья 10', nameKy: 'Кели 10', minCol: 29, maxCol: 31, minRow: 27, maxRow: 29, floor: 'earth', ceilingHeight: 2.7, dome: true },
];

// Single-tile doorways carved between rooms matching every opening on the blueprint
export const TASH_DOORWAYS: readonly TashArchDef[] = [
  // Grand central corridor <-> Side halls (Hall 15 opens directly across cols 16..18)
  { col: 15, row: 17, axis: 'x', low: false }, // central <-> Hall 13
  { col: 19, row: 17, axis: 'x', low: false }, // central <-> Hall 14
  // West/East side alcoves <-> Grand Hall 15
  { col: 13, row: 11, axis: 'x', low: false },
  { col: 13, row: 12, axis: 'x', low: false },
  { col: 21, row: 11, axis: 'x', low: false },
  { col: 21, row: 12, axis: 'x', low: false },
  // Upper rooms <-> North corridor
  { col: 15, row: 3, axis: 'x', low: true }, // 19 <-> north corridor
  { col: 11, row: 3, axis: 'x', low: true }, // 20 (pit) <-> 19
  { col: 19, row: 3, axis: 'x', low: true }, // 21 <-> north corridor
  { col: 13, row: 7, axis: 'x', low: true }, // 18 <-> north corridor
  { col: 14, row: 7, axis: 'x', low: true },
  { col: 15, row: 7, axis: 'x', low: true },
  { col: 19, row: 7, axis: 'x', low: true }, // 22 <-> north corridor
  { col: 20, row: 7, axis: 'x', low: true },
  { col: 21, row: 7, axis: 'x', low: true },
  // Well 25 <-> East gallery 24
  { col: 28, row: 3, axis: 'x', low: true },
  // East Hall 14 <-> Cell 9 (south vertical link as drawn!)
  { col: 30, row: 19, axis: 'z', low: true },
  // West cells 4, 5, 6, 3 <-> West cell corridor
  { col: 4, row: 23, axis: 'z', low: true }, // 4 -> west corridor
  { col: 8, row: 23, axis: 'z', low: true }, // 5 -> west corridor
  { col: 12, row: 23, axis: 'z', low: true }, // 6 -> west corridor
  { col: 4, row: 26, axis: 'z', low: true }, // 3 -> west corridor
  // Cell 2 <-> Cell 1 <-> Central corridor (exact blueprint chain!)
  { col: 11, row: 28, axis: 'x', low: true }, // 2 <-> 1
  { col: 15, row: 28, axis: 'x', low: true }, // 1 <-> central corridor
  // East cells 7, 8, 9, 12, 11, 10 <-> East cell corridor
  { col: 22, row: 23, axis: 'z', low: true }, // 7 -> east corridor
  { col: 26, row: 23, axis: 'z', low: true }, // 8 -> east corridor
  { col: 30, row: 23, axis: 'z', low: true }, // 9 -> east corridor
  { col: 22, row: 26, axis: 'z', low: true }, // 12 -> east corridor
  { col: 26, row: 26, axis: 'z', low: true }, // 11 -> east corridor
  { col: 30, row: 26, axis: 'z', low: true }, // 10 -> east corridor
];

export interface TashGridCell {
  walkable: boolean;
  floor: TashFloorType;
  roomId: string | null;
  roomNumber: number | null;
  ceilingHeight: number;
  isDoorway: boolean;
  lowDoorway: boolean;
}

// Build exact 35x36 cell matrix from TASH_ROOMS + TASH_DOORWAYS
export const TASH_GRID: TashGridCell[][] = (() => {
  const grid: TashGridCell[][] = Array.from({ length: TASH_ROWS }, () =>
    Array.from({ length: TASH_COLS }, () => ({
      walkable: false,
      floor: 'stone' as TashFloorType,
      roomId: null,
      roomNumber: null,
      ceilingHeight: TASH_WALL_HEIGHT,
      isDoorway: false,
      lowDoorway: false,
    }))
  );

  for (const room of TASH_ROOMS) {
    for (let r = room.minRow; r <= room.maxRow; r++) {
      for (let c = room.minCol; c <= room.maxCol; c++) {
        if (r < 0 || r >= TASH_ROWS || c < 0 || c >= TASH_COLS) continue;
        grid[r][c] = {
          walkable: true,
          floor: room.floor,
          roomId: room.id,
          roomNumber: room.number,
          ceilingHeight: room.ceilingHeight,
          isDoorway: false,
          lowDoorway: false,
        };
      }
    }
  }

  for (const door of TASH_DOORWAYS) {
    if (door.row < 0 || door.row >= TASH_ROWS || door.col < 0 || door.col >= TASH_COLS) continue;
    const prev = grid[door.row][door.col];
    grid[door.row][door.col] = {
      walkable: true,
      floor: prev.roomId ? prev.floor : 'stone',
      roomId: prev.roomId ?? 'doorway',
      roomNumber: prev.roomNumber,
      ceilingHeight: door.low ? TASH_LOW_ARCH_HEIGHT : TASH_STD_ARCH_HEIGHT,
      isDoorway: true,
      lowDoorway: Boolean(door.low),
    };
  }

  return grid;
})();

export function gridToWorld(col: number, row: number): { x: number; z: number } {
  return {
    x: (col - TASH_COLS / 2 + 0.5) * TASH_CELL,
    z: (row - TASH_ROWS / 2 + 0.5) * TASH_CELL,
  };
}

export function worldToGrid(x: number, z: number): { col: number; row: number } {
  return {
    col: Math.floor(x / TASH_CELL + TASH_COLS / 2),
    row: Math.floor(z / TASH_CELL + TASH_ROWS / 2),
  };
}

export function getRoomCenterWorld(roomId: string): { x: number; z: number } {
  const room = TASH_ROOMS.find((rm) => rm.id === roomId);
  if (!room) return gridToWorld(17, 33);
  return gridToWorld((room.minCol + room.maxCol) / 2, (room.minRow + room.maxRow) / 2);
}

// Landmark positions (exact coordinates for hearth, well, pit-zindan, and main door)
export const TASH_SPAWN = gridToWorld(17, 33);
export const TASH_MAIN_DOOR_POS = {
  x: gridToWorld(17, 34).x,
  z: gridToWorld(17, 34).z + TASH_CELL * 0.48,
};
export const TASH_HEARTH_POS = getRoomCenterWorld('hall_15');
export const TASH_WELL_POS = gridToWorld(26, 3);
export const TASH_PIT_POS = gridToWorld(9, 3);

export const TASH_WELL_OUTER_RADIUS = 0.78;
export const TASH_HEARTH_RADIUS = 0.85;
export const TASH_PIT_HALF_SIZE = 0.88;
export const TASH_PIT_FLOOR_Y = -3.55;

// Sleeping pallet beside the hearth in Hall 15 (holds Shard 4; mounted on Jez Tyrmak's belt in Part 3)
export const TASH_HEARTH_PALLET_POS = {
  x: TASH_HEARTH_POS.x - 1.55,
  z: TASH_HEARTH_POS.z - 1.35,
};

// Safe back-corner pedestal coordinates for all 12 cells (keeps doorways clear)
export const TASH_CELL_SHARD_SPOTS: ReadonlyArray<{ roomId: string; roomNumber: number; col: number; row: number }> = [
  { roomId: 'cell_1', roomNumber: 1, col: 13, row: 29 },
  { roomId: 'cell_2', roomNumber: 2, col: 8, row: 29 },
  { roomId: 'cell_3', roomNumber: 3, col: 4, row: 29 },
  { roomId: 'cell_4', roomNumber: 4, col: 4, row: 20 },
  { roomId: 'cell_5', roomNumber: 5, col: 8, row: 20 },
  { roomId: 'cell_6', roomNumber: 6, col: 12, row: 20 },
  { roomId: 'cell_7', roomNumber: 7, col: 22, row: 20 },
  { roomId: 'cell_8', roomNumber: 8, col: 26, row: 20 },
  { roomId: 'cell_9', roomNumber: 9, col: 29, row: 21 },
  { roomId: 'cell_10', roomNumber: 10, col: 30, row: 29 },
  { roomId: 'cell_11', roomNumber: 11, col: 26, row: 29 },
  { roomId: 'cell_12', roomNumber: 12, col: 22, row: 29 },
];

export interface TashDoorJamb {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
  axis: 'x' | 'z';
}

// Single source of truth for doorway side-jamb visuals AND physics hitboxes.
// Skips shared interior seams on double-wide archways (e.g. Hall 15 alcoves (13,11)-(13,12)).
export const TASH_DOORWAY_JAMBS: readonly TashDoorJamb[] = (() => {
  const list: TashDoorJamb[] = [];
  const sideOffset = TASH_CELL * 0.43; // 0.5805m from center
  const halfThick = 0.095; // 0.19m total thickness
  const halfSpan = TASH_CELL * 0.49;
  const hasDoorAt = (col: number, row: number, axis: 'x' | 'z') =>
    TASH_DOORWAYS.some((d) => d.col === col && d.row === row && d.axis === axis);

  for (const door of TASH_DOORWAYS) {
    const { x, z } = gridToWorld(door.col, door.row);
    const height = door.low ? TASH_LOW_ARCH_HEIGHT : TASH_STD_ARCH_HEIGHT;
    if (door.axis === 'x') {
      // North jamb (-Z) & South jamb (+Z)
      if (!hasDoorAt(door.col, door.row - 1, 'x')) {
        list.push({ x, z: z - sideOffset, halfW: halfSpan, halfD: halfThick, height, axis: 'x' });
      }
      if (!hasDoorAt(door.col, door.row + 1, 'x')) {
        list.push({ x, z: z + sideOffset, halfW: halfSpan, halfD: halfThick, height, axis: 'x' });
      }
    } else {
      // West jamb (-X) & East jamb (+X)
      if (!hasDoorAt(door.col - 1, door.row, 'z')) {
        list.push({ x: x - sideOffset, z, halfW: halfThick, halfD: halfSpan, height, axis: 'z' });
      }
      if (!hasDoorAt(door.col + 1, door.row, 'z')) {
        list.push({ x: x + sideOffset, z, halfW: halfThick, halfD: halfSpan, height, axis: 'z' });
      }
    }
  }
  return list;
})();

export interface TashHidingSpot {
  id: string;
  roomId: string;
  x: number;
  z: number;
  /** Outward yaw in Three.js camera convention (0 = faces -Z north, Math.PI = +Z south, -PI/2 = +X east, +PI/2 = -X west) */
  faceYaw: number;
  /** Outward forward vector for mesh rotation (0 = +Z, PI = -Z, +PI/2 = +X, -PI/2 = -X) */
  meshRotY: number;
  exitX: number;
  exitZ: number;
}

function makeHidingSpot(
  id: string,
  roomId: string,
  wallX: number,
  wallZ: number,
  dir: 'N' | 'S' | 'E' | 'W'
): TashHidingSpot {
  // Outward unit vector pointing from wardrobe back toward room center
  const outX = dir === 'E' ? 1 : dir === 'W' ? -1 : 0;
  const outZ = dir === 'S' ? 1 : dir === 'N' ? -1 : 0;
  // Camera lookAt yaw in this engine: fwd = (-sin(yaw), 0, -cos(yaw))
  const faceYaw = dir === 'N' ? 0 : dir === 'S' ? Math.PI : dir === 'E' ? -Math.PI / 2 : Math.PI / 2;
  // Mesh front is +Z: meshRotY turns +Z toward (outX, outZ)
  const meshRotY = dir === 'S' ? 0 : dir === 'N' ? Math.PI : dir === 'E' ? Math.PI / 2 : -Math.PI / 2;
  return {
    id,
    roomId,
    x: wallX + outX * 0.34,
    z: wallZ + outZ * 0.34,
    faceYaw,
    meshRotY,
    exitX: wallX + outX * 1.18,
    exitZ: wallZ + outZ * 1.18,
  };
}

// Hiding wardrobes placed inside cells (1-4, 6-12) AND in high-traffic standing halls/corridors
// where Jez actively patrols and chases. Zero hiding spots in chase galleries 17 or 24!
export const TASH_HIDING_SPOTS: readonly TashHidingSpot[] = (() => {
  const halfCell = TASH_CELL * 0.5;
  const wallEdge = (col: number, row: number) => gridToWorld(col, row);
  const c1 = wallEdge(13, 27);
  const c2 = wallEdge(7, 28);
  const c3 = wallEdge(3, 28);
  const c4 = wallEdge(3, 21);
  const c6 = wallEdge(13, 21);
  const c7 = wallEdge(21, 21);
  const c8 = wallEdge(27, 21);
  const c9 = wallEdge(31, 21);
  const c10 = wallEdge(31, 28);
  const c11 = wallEdge(27, 28);
  const c12 = wallEdge(21, 28);
  // High-traffic standing hiding wardrobes (corridors & halls 13/14)
  const cw = wallEdge(16, 20);
  const ce = wallEdge(18, 28);
  const h13 = wallEdge(9, 18);
  const h14 = wallEdge(25, 18);
  const wc = wallEdge(9, 25);
  const ec = wallEdge(24, 25);
  return [
    makeHidingSpot('hide_cell_1', 'cell_1', c1.x, c1.z - halfCell, 'S'),
    makeHidingSpot('hide_cell_2', 'cell_2', c2.x - halfCell, c2.z, 'E'),
    makeHidingSpot('hide_cell_3', 'cell_3', c3.x - halfCell, c3.z, 'E'),
    makeHidingSpot('hide_cell_4', 'cell_4', c4.x - halfCell, c4.z, 'E'),
    makeHidingSpot('hide_cell_6', 'cell_6', c6.x + halfCell, c6.z, 'W'),
    makeHidingSpot('hide_cell_7', 'cell_7', c7.x - halfCell, c7.z, 'E'),
    makeHidingSpot('hide_cell_8', 'cell_8', c8.x + halfCell, c8.z, 'W'),
    makeHidingSpot('hide_cell_9', 'cell_9', c9.x + halfCell, c9.z, 'W'),
    makeHidingSpot('hide_cell_10', 'cell_10', c10.x + halfCell, c10.z, 'W'),
    makeHidingSpot('hide_cell_11', 'cell_11', c11.x + halfCell, c11.z, 'W'),
    makeHidingSpot('hide_cell_12', 'cell_12', c12.x - halfCell, c12.z, 'E'),
    // Strategic standing-zone wardrobes (avoiding sconces, doorways & Hall 14 sleepers)
    makeHidingSpot('hide_central_west', 'central_corridor', cw.x - halfCell, cw.z, 'E'),
    makeHidingSpot('hide_central_east', 'central_corridor', ce.x + halfCell, ce.z, 'W'),
    makeHidingSpot('hide_hall_13', 'hall_13', h13.x, h13.z + halfCell, 'N'),
    makeHidingSpot('hide_hall_14', 'hall_14', h14.x, h14.z + halfCell, 'N'),
    makeHidingSpot('hide_west_corr', 'west_cell_corridor', wc.x, wc.z + halfCell, 'N'),
    makeHidingSpot('hide_east_corr', 'east_cell_corridor', ec.x, ec.z + halfCell, 'N'),
  ];
})();

export function getRoomAtWorld(x: number, z: number): TashRoomDef | null {
  const { col, row } = worldToGrid(x, z);
  if (row < 0 || row >= TASH_ROWS || col < 0 || col >= TASH_COLS) return null;
  const cell = TASH_GRID[row][col];
  if (!cell.roomId) return null;
  return TASH_ROOMS.find((rm) => rm.id === cell.roomId) ?? null;
}

export function getFloorAtWorld(x: number, z: number): TashFloorType {
  const { col, row } = worldToGrid(x, z);
  if (row < 0 || row >= TASH_ROWS || col < 0 || col >= TASH_COLS) return 'stone';
  return TASH_GRID[row][col].floor;
}

export function isCellWalkable(col: number, row: number): boolean {
  if (row < 0 || row >= TASH_ROWS || col < 0 || col >= TASH_COLS) return false;
  return TASH_GRID[row][col].walkable;
}

function pushOutOfBox(
  x: number,
  z: number,
  radius: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): { x: number; z: number } {
  const cx = Math.max(minX, Math.min(x, maxX));
  const cz = Math.max(minZ, Math.min(z, maxZ));
  const dx = x - cx;
  const dz = z - cz;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) return { x, z };
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    return { x: x + (dx / dist) * push, z: z + (dz / dist) * push };
  }
  const dl = Math.abs(x - minX);
  const dr = Math.abs(maxX - x);
  const dt = Math.abs(z - minZ);
  const db = Math.abs(maxZ - z);
  const m = Math.min(dl, dr, dt, db);
  if (m === dl) return { x: minX - radius, z };
  if (m === dr) return { x: maxX + radius, z };
  if (m === dt) return { x, z: minZ - radius };
  return { x, z: maxZ + radius };
}

function pushOutOfCircle(
  x: number,
  z: number,
  playerR: number,
  cx: number,
  cz: number,
  obstacleR: number
): { x: number; z: number } {
  const dx = x - cx;
  const dz = z - cz;
  const minDist = playerR + obstacleR;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) return { x, z };
  if (distSq < 1e-8) return { x: cx + minDist, z: cz };
  const dist = Math.sqrt(distSq);
  const s = minDist / dist;
  return { x: cx + dx * s, z: cz + dz * s };
}

export interface TashMoveResult {
  x: number;
  z: number;
  room: TashRoomDef | null;
  floor: TashFloorType;
  blockedByLowDoor: boolean;
  underLowDoor: boolean;
}

export function resolveTashRabatMove(
  prevX: number,
  prevZ: number,
  dx: number,
  dz: number,
  crouching: boolean,
  mainDoorOpen = false
): TashMoveResult {
  const totalDist = Math.hypot(dx, dz);
  const maxStep = TASH_CELL * 0.35;
  const steps = Math.max(1, Math.ceil(totalDist / maxStep));
  const stepDx = dx / steps;
  const stepDz = dz / steps;

  let x = prevX;
  let z = prevZ;
  let blockedByLowDoor = false;

  for (let s = 0; s < steps; s++) {
    const prevCellPos = worldToGrid(x, z);
    x += stepDx;
    z += stepDz;

    for (let pass = 0; pass < 2; pass++) {
      const { col, row } = worldToGrid(x, z);
      for (let rr = row - 1; rr <= row + 1; rr++) {
        for (let cc = col - 1; cc <= col + 1; cc++) {
          const cell =
            rr >= 0 && rr < TASH_ROWS && cc >= 0 && cc < TASH_COLS
              ? TASH_GRID[rr][cc]
              : null;
          // Allow stepping out through the open main entrance portal when all 4 tunduk shards are installed
          const isOpenExitCell = mainDoorOpen && rr === 35 && cc >= 16 && cc <= 18;
          const treatAsSolid =
            !isOpenExitCell &&
            (!cell ||
              !cell.walkable ||
              (cell.lowDoorway && !crouching && (cc !== prevCellPos.col || rr !== prevCellPos.row)));

          if (!treatAsSolid) continue;
          const center = gridToWorld(cc, rr);
          const half = TASH_CELL / 2;
          const pushed = pushOutOfBox(
            x,
            z,
            TASH_PLAYER_RADIUS,
            center.x - half,
            center.x + half,
            center.z - half,
            center.z + half
          );
          if (cell?.lowDoorway && !crouching && (pushed.x !== x || pushed.z !== z)) {
            blockedByLowDoor = true;
          }
          x = pushed.x;
          z = pushed.z;
        }
      }

      // Solid hitboxes for doorway stone side jambs matching visuals 1-to-1
      for (const jamb of TASH_DOORWAY_JAMBS) {
        if (Math.abs(x - jamb.x) > 1.8 || Math.abs(z - jamb.z) > 1.8) continue;
        const pushed = pushOutOfBox(
          x,
          z,
          TASH_PLAYER_RADIUS,
          jamb.x - jamb.halfW,
          jamb.x + jamb.halfW,
          jamb.z - jamb.halfD,
          jamb.z + jamb.halfD
        );
        x = pushed.x;
        z = pushed.z;
      }

      // Solid hitboxes for carved hiding wardrobes so player doesn't clip through them
      for (const spot of TASH_HIDING_SPOTS) {
        if (Math.abs(x - spot.x) > 1.4 || Math.abs(z - spot.z) > 1.4) continue;
        const rotated = Math.abs(Math.sin(spot.meshRotY)) > 0.5;
        const hw = rotated ? 0.34 : 0.44;
        const hd = rotated ? 0.44 : 0.34;
        const pushed = pushOutOfBox(
          x,
          z,
          TASH_PLAYER_RADIUS,
          spot.x - hw,
          spot.x + hw,
          spot.z - hd,
          spot.z + hd
        );
        x = pushed.x;
        z = pushed.z;
      }

      // Solid rim collisions for central Hearth (15), Well (25), and Pit-Zindan (20) guardrail
      const afterHearth = pushOutOfCircle(
        x,
        z,
        TASH_PLAYER_RADIUS,
        TASH_HEARTH_POS.x,
        TASH_HEARTH_POS.z,
        TASH_HEARTH_RADIUS
      );
      x = afterHearth.x;
      z = afterHearth.z;

      const afterWell = pushOutOfCircle(
        x,
        z,
        TASH_PLAYER_RADIUS,
        TASH_WELL_POS.x,
        TASH_WELL_POS.z,
        TASH_WELL_OUTER_RADIUS
      );
      x = afterWell.x;
      z = afterWell.z;

      const afterPit = pushOutOfBox(
        x,
        z,
        TASH_PLAYER_RADIUS,
        TASH_PIT_POS.x - TASH_PIT_HALF_SIZE,
        TASH_PIT_POS.x + TASH_PIT_HALF_SIZE,
        TASH_PIT_POS.z - TASH_PIT_HALF_SIZE,
        TASH_PIT_POS.z + TASH_PIT_HALF_SIZE
      );
      x = afterPit.x;
      z = afterPit.z;
    }
  }

  const finalCellPos = worldToGrid(x, z);
  const underLowDoor =
    finalCellPos.row >= 0 &&
    finalCellPos.row < TASH_ROWS &&
    finalCellPos.col >= 0 &&
    finalCellPos.col < TASH_COLS &&
    TASH_GRID[finalCellPos.row][finalCellPos.col].lowDoorway;

  return {
    x,
    z,
    room: getRoomAtWorld(x, z),
    floor: getFloorAtWorld(x, z),
    blockedByLowDoor,
    underLowDoor,
  };
}

// Compute reachable cells from entrance spawn (used by unit tests to guarantee zero blocked rooms)
export function getReachableCellKeys(): Set<string> {
  const start = worldToGrid(TASH_SPAWN.x, TASH_SPAWN.z);
  const visited = new Set<string>();
  const queue: Array<{ c: number; r: number }> = [{ c: start.col, r: start.row }];
  visited.add(`${start.col},${start.row}`);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const [dc, dr] of dirs) {
      const nc = cur.c + dc;
      const nr = cur.r + dr;
      const key = `${nc},${nr}`;
      if (visited.has(key) || !isCellWalkable(nc, nr)) continue;
      visited.add(key);
      queue.push({ c: nc, r: nr });
    }
  }
  return visited;
}
