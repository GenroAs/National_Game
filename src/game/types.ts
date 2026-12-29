import { ControlModePreference } from './inputMode';

export type Language = 'ru' | 'ky';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type GameMode = 'title' | 'playing' | 'paused' | 'inventory' | 'victory' | 'gameover';

export type PlayerStance = 'standing' | 'crouching' | 'hidden';

export type AlbastyState = 'patrol' | 'combing' | 'investigate' | 'chase' | 'search' | 'banished';

export type InteractableKind = 'wardrobe' | 'battery' | 'hair_strand' | 'tablet';

export interface Vec2 {
  x: number;
  z: number;
}

export interface AABB2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface QualityPreset {
  id: GraphicsQuality;
  pixelRatioCap: number;
  shadowMapSize: number;
  enableShadows: boolean;
  enablePostProcessing: boolean;
  fogDensity: number;
  dustCount: number;
}

export const QUALITY_PRESETS: Record<GraphicsQuality, QualityPreset> = {
  low: {
    id: 'low',
    pixelRatioCap: 1.0,
    shadowMapSize: 512,
    enableShadows: false,
    enablePostProcessing: false,
    fogDensity: 0.036,
    dustCount: 40,
  },
  medium: {
    id: 'medium',
    pixelRatioCap: 1.5,
    shadowMapSize: 1024,
    enableShadows: true,
    enablePostProcessing: false,
    fogDensity: 0.028,
    dustCount: 90,
  },
  high: {
    id: 'high',
    pixelRatioCap: 2.0,
    shadowMapSize: 2048,
    enableShadows: true,
    enablePostProcessing: true,
    fogDensity: 0.024,
    dustCount: 150,
  },
};

export interface InteractableHint {
  id: string;
  kind: InteractableKind;
  distance: number;
}

export interface InventoryItem {
  id: string;
  kind: 'flashlight' | 'battery' | 'hair_strand' | 'note';
  count: number;
}

export interface SubtitleCue {
  id: string;
  speaker: 'narrator' | 'bakai' | 'albarsty' | 'player';
  textKey: string;
  expiresAt: number;
}

export interface SaveProgress {
  version: number;
  unlockedStage: number; // 1 = Burana, 2..5 future stages
  buranaCleared: boolean;
  bestTimeSec: number | null;
  language: Language;
  quality: GraphicsQuality;
  muted: boolean;
  tabletRead: boolean;
  exposure: number;
  ambientLevel: number;
  fogDensity: number;
  controlMode: ControlModePreference;
}

export interface EndRunSnapshot {
  outcome: 'victory' | 'gameover';
  elapsedSec: number;
  bestTimeSec: number | null;
  timesHidden: number;
  batteriesCollected: number;
  tabletRead: boolean;
  caughtCount: number;
  maxSuspicion: number;
}

export interface HudSnapshot {
  mode: GameMode;
  battery: number; // 0..100
  spareBatteries: number;
  flashlightOn: boolean;
  stamina: number; // 0..100
  breath: number; // 0..100
  holdingBreath: boolean;
  stance: PlayerStance;
  suspicion: number; // 0..100 (Albasty awareness)
  albastyState: AlbastyState;
  albastyDistance: number;
  hairCollected: boolean;
  tabletRead: boolean;
  timesHidden: number;
  noiseLevel: number; // 0..100
  pointerLocked: boolean;
  activeHint: InteractableHint | null;
  subtitle: SubtitleCue | null;
  jumpscareAlpha: number; // 0..1
  hurtFlash: number; // 0..1
  elapsedSec: number;
  isSoftwareGl: boolean;
  muted: boolean;
  endRun: EndRunSnapshot | null;
  damageFlashTimer: number;
  lives: number;
  maxLives: number;
  objectiveStep: 'find_hair' | 'escape_done';
  hidingAlert: boolean; // true when Albasty is inspecting the wardrobe
}
