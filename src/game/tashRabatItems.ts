import { TASH_CELL_SHARD_SPOTS, gridToWorld } from './tashRabatMap';

export type TundukShardId = 'cell' | 'well' | 'pit' | 'hearth';

export const TUNDUK_SHARD_ORDER: readonly TundukShardId[] = ['cell', 'well', 'pit', 'hearth'];

export const TUNDUK_WELL_PULL_DURATION = 2.6; // seconds holding E while staring down the well
export const TUNDUK_HEARTH_TAKE_DURATION = 1.05; // seconds holding E at the hearth pallet
export const TUNDUK_TOTAL_SHARDS = 4;

export interface CellShardSpot {
  roomId: string;
  roomNumber: number;
  x: number;
  z: number;
}

export interface TashShardState {
  id: TundukShardId;
  status: 'world' | 'carried' | 'inserted';
}

export interface TashObjectiveState {
  cellSpot: CellShardSpot;
  shards: Record<TundukShardId, TashShardState>;
  wellPullProgress: number; // 0..1
  hearthTakeProgress: number; // 0..1
  doorOpen: boolean;
  doorOpenProgress: number; // 0..1 smooth swing animation
  dawnIntensity: number; // 0..1 smooth light bloom through tunduk
  escaped: boolean;
}

export interface TashInteractPrompt {
  action:
    | 'pickup_cell'
    | 'pull_well'
    | 'enter_pit'
    | 'pickup_pit'
    | 'exit_pit'
    | 'take_hearth'
    | 'insert_door'
    | 'door_locked_empty'
    | 'door_exit'
    | 'enter_hide'
    | 'exit_hide';
  holdRequired: boolean;
  progress: number; // 0..1
  labelRu: string;
  labelKy: string;
}

export function pickRandomCellShardSpot(rng: () => number = Math.random): CellShardSpot {
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * TASH_CELL_SHARD_SPOTS.length);
  const chosen = TASH_CELL_SHARD_SPOTS[idx];
  const world = gridToWorld(chosen.col, chosen.row);
  return {
    roomId: chosen.roomId,
    roomNumber: chosen.roomNumber,
    x: world.x,
    z: world.z,
  };
}

export function createInitialObjectiveState(rng: () => number = Math.random): TashObjectiveState {
  return {
    cellSpot: pickRandomCellShardSpot(rng),
    shards: {
      cell: { id: 'cell', status: 'world' },
      well: { id: 'well', status: 'world' },
      pit: { id: 'pit', status: 'world' },
      hearth: { id: 'hearth', status: 'world' },
    },
    wellPullProgress: 0,
    hearthTakeProgress: 0,
    doorOpen: false,
    doorOpenProgress: 0,
    dawnIntensity: 0,
    escaped: false,
  };
}

export function countShardsFound(state: TashObjectiveState): number {
  let count = 0;
  for (const id of TUNDUK_SHARD_ORDER) {
    if (state.shards[id].status !== 'world') count++;
  }
  return count;
}

export function countShardsInserted(state: TashObjectiveState): number {
  let count = 0;
  for (const id of TUNDUK_SHARD_ORDER) {
    if (state.shards[id].status === 'inserted') count++;
  }
  return count;
}

export function getCarriedShards(state: TashObjectiveState): TundukShardId[] {
  return TUNDUK_SHARD_ORDER.filter((id) => state.shards[id].status === 'carried');
}

export function collectShard(state: TashObjectiveState, id: TundukShardId): boolean {
  const shard = state.shards[id];
  if (shard.status !== 'world') return false;
  shard.status = 'carried';
  if (id === 'well') state.wellPullProgress = 1;
  if (id === 'hearth') state.hearthTakeProgress = 1;
  return true;
}

export function insertNextCarriedShard(
  state: TashObjectiveState
): { insertedId: TundukShardId | null; totalInserted: number; completed: boolean } {
  const carried = getCarriedShards(state);
  if (carried.length === 0) {
    return {
      insertedId: null,
      totalInserted: countShardsInserted(state),
      completed: state.doorOpen,
    };
  }
  const nextId = carried[0];
  state.shards[nextId].status = 'inserted';
  const totalInserted = countShardsInserted(state);
  const completed = totalInserted >= TUNDUK_TOTAL_SHARDS;
  if (completed) {
    state.doorOpen = true;
  }
  return { insertedId: nextId, totalInserted, completed };
}

/**
 * Monster escalation curve wired for Part 3 (Jez Tyrmak).
 * Each collected Tunduk shard permanently raises her movement speed.
 */
export function getJezSpeedMultiplier(shardsFound: number): number {
  const clamped = Math.max(0, Math.min(TUNDUK_TOTAL_SHARDS, Math.floor(shardsFound)));
  switch (clamped) {
    case 0:
      return 1.0;
    case 1:
      return 1.14;
    case 2:
      return 1.28;
    case 3:
      return 1.44;
    default:
      return 1.62;
  }
}

export const SHARD_NAMES: Record<TundukShardId, { ru: string; ky: string }> = {
  cell: { ru: 'Осколок из кельи', ky: 'Келидеги бөлүк' },
  well: { ru: 'Осколок со дна колодца', ky: 'Кудук түбүндөгү бөлүк' },
  pit: { ru: 'Осколок из ямы-зиндана', ky: 'Зиндандагы бөлүк' },
  hearth: { ru: 'Осколок у очага', ky: 'Очоктогу бөлүк' },
};
