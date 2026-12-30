export type TashScareId =
  | 'claws_slit'
  | 'mimic_voice'
  | 'lamps_blackout'
  | 'wall_footsteps'
  | 'scratched_door'
  | 'well_reflection'
  | 'beshik_lullaby'
  | 'disappearing_travelers';

export interface ScareContext {
  dt: number;
  roomId: string | null;
  hiding: boolean;
  pullingWell: boolean;
  playerMoving: boolean;
  playerStoppedRecently: boolean;
  inPit: boolean;
  jezSleeping: boolean;
  rng?: () => number;
}

export interface ScareTriggerEvent {
  id: TashScareId;
  phraseRu?: string;
  phraseKy?: string;
}

export const MIMIC_PHRASES: ReadonlyArray<{ ru: string; ky: string }> = [
  { ru: '«Где я?.. Есть кто-нибудь?..»', ky: '«Мен кайдамын?.. Ким бар?..»' },
  { ru: '«Мне холодно... откройте дверь...»', ky: '«Үшүп кеттим... эшикти ачкыла...»' },
  { ru: '«Иди сюда... здесь светло...»', ky: '«Бери кел... бул жер жарык...»' },
  { ru: '«Не оборачивайся...»', ky: '«Артыңа караба...»' },
];

export class TashScareDirector {
  public lastScareId: TashScareId | null = null;
  public cooldownTimer = 18; // seconds until next ambient scare allowed
  public activeScare: TashScareId | null = null;
  public activeTimer = 0;

  // Persistent scare world states
  public travelersRemaining = 5; // Hall 14: 5 -> 4 -> 3 -> 2 -> 1 -> 0
  private wasInHall14 = false;
  public scratchesActive = false;
  public beshikActive = false;
  public beshikTimer = 0;
  public wellFaceActive = false;
  public wellFaceTimer = 0;
  public clawsSlitActive = false;
  public clawsSlitTimer = 0;
  public lampsBlackoutActive = false;
  public lampsBlackoutProgress = 0; // 0..1 sweeping down corridor toward player

  // Echoed wall footsteps state (repeats player's steps + 1 extra!)
  public pendingWallSteps = 0;
  public wallStepTimer = 0;

  public reset(): void {
    this.lastScareId = null;
    this.cooldownTimer = 18;
    this.activeScare = null;
    this.activeTimer = 0;
    this.travelersRemaining = 5;
    this.wasInHall14 = false;
    this.scratchesActive = false;
    this.beshikActive = false;
    this.beshikTimer = 0;
    this.wellFaceActive = false;
    this.wellFaceTimer = 0;
    this.clawsSlitActive = false;
    this.clawsSlitTimer = 0;
    this.lampsBlackoutActive = false;
    this.lampsBlackoutProgress = 0;
    this.pendingWallSteps = 0;
    this.wallStepTimer = 0;
  }

  private pickAllowed(candidates: TashScareId[], rng: () => number): TashScareId | null {
    const filtered = candidates.filter((id) => id !== this.lastScareId);
    if (filtered.length === 0) return null;
    const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * filtered.length);
    return filtered[idx];
  }

  public triggerSpecific(id: TashScareId, rng: () => number = Math.random): ScareTriggerEvent {
    this.lastScareId = id;
    this.activeScare = id;
    this.cooldownTimer = 24 + rng() * 14; // rare & unpredictable

    switch (id) {
      case 'claws_slit':
        this.clawsSlitActive = true;
        this.clawsSlitTimer = 3.2;
        this.activeTimer = 3.2;
        return { id };
      case 'well_reflection':
        this.wellFaceActive = true;
        this.wellFaceTimer = 3.8;
        this.activeTimer = 3.8;
        return { id };
      case 'beshik_lullaby':
        this.beshikActive = true;
        this.beshikTimer = 7.5;
        this.activeTimer = 7.5;
        return { id };
      case 'lamps_blackout':
        this.lampsBlackoutActive = true;
        this.lampsBlackoutProgress = 0;
        this.activeTimer = 6.5;
        return { id };
      case 'wall_footsteps':
        this.pendingWallSteps = 4; // 3 echoes + 1 extra haunting step!
        this.wallStepTimer = 0.42;
        this.activeTimer = 3.0;
        return { id };
      case 'scratched_door':
        this.scratchesActive = true;
        this.activeTimer = 4.0;
        return { id };
      case 'disappearing_travelers':
        if (this.travelersRemaining > 0) {
          this.travelersRemaining--;
        }
        this.activeTimer = 3.0;
        return { id };
      case 'mimic_voice': {
        const p = MIMIC_PHRASES[Math.floor(Math.max(0, Math.min(0.9999, rng())) * MIMIC_PHRASES.length)];
        this.activeTimer = 4.2;
        return { id, phraseRu: p.ru, phraseKy: p.ky };
      }
    }
  }

  public tick(ctx: ScareContext): {
    triggered: ScareTriggerEvent | null;
    playWallStep: { extraStep: boolean } | null;
  } {
    const rng = ctx.rng ?? Math.random;
    let triggered: ScareTriggerEvent | null = null;
    let playWallStep: { extraStep: boolean } | null = null;

    // Advance active scare effect timers
    if (this.activeTimer > 0) {
      this.activeTimer = Math.max(0, this.activeTimer - ctx.dt);
      if (this.activeTimer === 0) this.activeScare = null;
    }
    if (this.clawsSlitActive) {
      this.clawsSlitTimer = Math.max(0, this.clawsSlitTimer - ctx.dt);
      if (this.clawsSlitTimer === 0) this.clawsSlitActive = false;
    }
    if (this.wellFaceActive) {
      this.wellFaceTimer = Math.max(0, this.wellFaceTimer - ctx.dt);
      if (this.wellFaceTimer === 0) this.wellFaceActive = false;
    }
    if (this.beshikActive) {
      this.beshikTimer = Math.max(0, this.beshikTimer - ctx.dt);
      if (this.beshikTimer === 0) this.beshikActive = false;
    }
    if (this.lampsBlackoutActive) {
      this.lampsBlackoutProgress += ctx.dt / 5.2;
      if (this.lampsBlackoutProgress >= 1.25) {
        this.lampsBlackoutActive = false;
        this.lampsBlackoutProgress = 0;
      }
    }

    // Echoed wall footsteps (3 matching steps + 1 extra haunting step!)
    if (this.pendingWallSteps > 0) {
      this.wallStepTimer -= ctx.dt;
      if (this.wallStepTimer <= 0) {
        const extraStep = this.pendingWallSteps === 1;
        this.pendingWallSteps--;
        this.wallStepTimer = extraStep ? 0.85 : 0.44;
        playWallStep = { extraStep };
      }
    }

    // Hall 14 sleeping travelers disappear one by one EVERY time player re-enters Hall 14!
    const inHall14 = ctx.roomId === 'hall_14';
    if (inHall14 && !this.wasInHall14 && this.travelersRemaining > 0) {
      if (this.lastScareId !== 'disappearing_travelers' && this.cooldownTimer < 16) {
        triggered = this.triggerSpecific('disappearing_travelers', rng);
      } else if (this.travelersRemaining < 5 || this.cooldownTimer <= 0) {
        // Still decrement silently once player returns from away so the mystery deepens!
        this.travelersRemaining--;
        this.lastScareId = 'disappearing_travelers';
      }
    }
    this.wasInHall14 = inHall14;

    if (triggered || ctx.inPit) {
      return { triggered, playWallStep };
    }

    // Cooldown countdown between rare ambient scares
    this.cooldownTimer -= ctx.dt;
    if (this.cooldownTimer > 0) {
      return { triggered: null, playWallStep };
    }

    // Gather contextually fitting scares (never repeats lastScareId back-to-back!)
    const candidates: TashScareId[] = [];
    if (ctx.hiding) {
      candidates.push('claws_slit', 'mimic_voice');
    } else if (ctx.pullingWell || ctx.roomId === 'well_25') {
      candidates.push('well_reflection', 'mimic_voice');
    } else if (ctx.roomId === 'cell_5') {
      candidates.push('beshik_lullaby', 'wall_footsteps');
    } else if (
      ctx.roomId === 'central_corridor' ||
      ctx.roomId === 'west_cell_corridor' ||
      ctx.roomId === 'east_cell_corridor'
    ) {
      candidates.push('lamps_blackout', 'mimic_voice', 'scratched_door');
      if (ctx.playerStoppedRecently || !ctx.playerMoving) {
        candidates.push('wall_footsteps');
      }
    } else {
      candidates.push('mimic_voice', 'scratched_door');
      if (ctx.playerStoppedRecently) candidates.push('wall_footsteps');
    }

    const chosen = this.pickAllowed(candidates, rng);
    if (chosen) {
      triggered = this.triggerSpecific(chosen, rng);
    } else {
      this.cooldownTimer = 14;
    }

    return { triggered, playWallStep };
  }
}
