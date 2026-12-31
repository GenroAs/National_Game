import { useCallback, useEffect, useRef, useState } from 'react';
import { SpiralDescentEngine, SpiralHudSnapshot } from './game/spiralEngine';
import { TashRabatEngine, TashRabatHudSnapshot } from './game/tashRabatEngine';
import { SunBeamEngine, SunBeamHudSnapshot } from './game/sunBeamEngine';
import { JailooEngine, JailooHudSnapshot } from './game/jailooEngine';
import { GameMode, GraphicsQuality, Language, SaveProgress } from './game/types';
import {
  ControlModePreference,
  detectBrowserTouchDevice,
  resolveTouchControlsActive,
} from './game/inputMode';
import {
  DEFAULT_AMBIENT_LEVEL,
  DEFAULT_EXPOSURE,
  DEFAULT_FOG_DENSITY,
  SAVE_STORAGE_KEY,
  defaultSaveProgress,
  formatTime,
  parseSaveProgress,
} from './game/rules';
import { NICHES, TIERS } from './game/spiralMath';
import { PlayableStage, TitleScreen } from './components/TitleScreen';
import { SpiralHudOverlay } from './components/HudOverlay';
import { TashRabatHud } from './components/TashRabatHud';
import { SunBeamHud } from './components/SunBeamHud';
import { JailooHud } from './components/JailooHud';
import { MobileTouchControls } from './components/MobileTouchControls';
import { PauseModal } from './components/Modals';
import { CornerFiligree } from './components/KyrgyzIcons';

function loadSave(): SaveProgress {
  try {
    return parseSaveProgress(window.localStorage.getItem(SAVE_STORAGE_KEY));
  } catch {
    return defaultSaveProgress();
  }
}

function writeSave(save: SaveProgress): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // ignore storage errors
  }
}

function getInitialStage(): PlayableStage {
  const stageParam = new URLSearchParams(window.location.search).get('stage');
  if (stageParam === 'burana') return 'burana';
  if (stageParam === 'tashrabat') return 'tashrabat';
  if (stageParam === 'sulaiman') return 'sulaiman';
  if (stageParam === 'jailoo') return 'jailoo';
  return 'jailoo';
}

const INITIAL_SPIRAL_HUD: SpiralHudSnapshot = {
  mode: 'title',
  tier: TIERS,
  totalTiers: TIERS,
  progressPct: 0,
  battery: 65,
  flashlightOn: true,
  stamina: 100,
  breath: 100,
  holdingBreath: false,
  crouching: false,
  inNiche: false,
  inLowNiche: false,
  blockedByLowLintel: false,
  onRottenStep: false,
  pointerLocked: false,
  muted: false,
  elapsedSec: 0,
  batteriesCollected: 0,
  timesHidden: 0,
  albastyDist: 12,
  albastyMode: 'patrol',
  suspicion: 0,
  screamerActive: false,
  screamerFlash: 0,
  exitReached: false,
  bestTimeSec: null,
  isSoftwareGl: false,
  fogFarMeters: Number((1 / DEFAULT_FOG_DENSITY).toFixed(1)),
};

const INITIAL_TASH_HUD: TashRabatHudSnapshot = {
  mode: 'title',
  roomId: 'vestibule',
  roomNumber: null,
  roomNameRu: 'Вход (главная дверь)',
  roomNameKy: 'Кирүү (башкы эшик)',
  floor: 'stone',
  flashlightOn: true,
  crouching: false,
  blockedByLowDoor: false,
  underLowDoor: false,
  pointerLocked: false,
  muted: false,
  isSoftwareGl: false,
  shards: {
    cell: 'world',
    well: 'world',
    pit: 'world',
    hearth: 'world',
  },
  shardsFound: 0,
  shardsInserted: 0,
  jezSpeedMultiplier: 1.0,
  inPit: false,
  pullingWell: false,
  doorOpen: false,
  elapsedSec: 0,
  prompt: null,
  toastRu: null,
  toastKy: null,
  hiding: false,
  jezDist: 20,
  jezState: 'sleep',
  screamerActive: false,
  screamerFlash: 0,
  timesHidden: 0,
  clawsSlitActive: false,
};

const INITIAL_SUN_HUD: SunBeamHudSnapshot = {
  mode: 'title',
  hallIndex: 1,
  totalHalls: 1,
  hallNameRu: 'Входной тоннель',
  hallNameKy: 'Кирүү өткөөлү',
  mirrorsLit: 1,
  totalMirrors: 5,
  sealHit: false,
  sealCharge: 0,
  gateOpen: false,
  transitionAlpha: 0,
  turningMirrorLabelRu: null,
  turningMirrorLabelKy: null,
  nearMirrorLabelRu: null,
  nearMirrorLabelKy: null,
  turnNoiseLevel: 0,
  sunDriftDeg: 0,
  sunStrength: 1,
  cloudActive: false,
  candleOn: true,
  crouching: false,
  pointerLocked: false,
  muted: false,
  elapsedSec: 0,
  isSoftwareGl: false,
  rocksLeft: 6,
  dooState: 'patrol',
  dooDist: 20,
  dooInPit: true,
  dooPetrifyPct: 0,
  dooPetrified: false,
  noticeRu: null,
  noticeKy: null,
  jumpscareAlpha: 0,
};

const INITIAL_JAILOO_HUD: JailooHudSnapshot = {
  mode: 'title',
  zoneNameRu: 'Соседнее стойбище',
  zoneNameKy: 'Коңшу жайлоо',
  emberPct: 90,
  blowing: false,
  lookingDown: false,
  crouching: false,
  sprinting: false,
  distanceToYurt: 123,
  progressPct: 0,
  pointerLocked: false,
  muted: false,
  elapsedSec: 0,
  isSoftwareGl: false,
  noticeRu: null,
  noticeKy: null,
  fadeAlpha: 0,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const spiralRef = useRef<SpiralDescentEngine | null>(null);
  const tashRef = useRef<TashRabatEngine | null>(null);
  const sunRef = useRef<SunBeamEngine | null>(null);
  const jailooRef = useRef<JailooEngine | null>(null);
  const pendingStartStageRef = useRef<PlayableStage | null>(null);
  const saveRef = useRef<SaveProgress>(loadSave());

  const [activeStage, setActiveStage] = useState<PlayableStage>(() => getInitialStage());
  const [language, setLanguage] = useState<Language>(saveRef.current.language);
  const [quality, setQuality] = useState<GraphicsQuality>(saveRef.current.quality);
  const [exposure, setExposure] = useState<number>(saveRef.current.exposure ?? DEFAULT_EXPOSURE);
  const [controlMode, setControlMode] = useState<ControlModePreference>(
    saveRef.current.controlMode ?? 'auto'
  );
  const [detectedTouch, setDetectedTouch] = useState<boolean>(() => detectBrowserTouchDevice());
  const [cleared, setCleared] = useState<boolean>(saveRef.current.buranaCleared);
  const [mode, setMode] = useState<GameMode>('title');
  const [muted, setMuted] = useState<boolean>(saveRef.current.muted);

  const [spiralHud, setSpiralHud] = useState<SpiralHudSnapshot>({
    ...INITIAL_SPIRAL_HUD,
    muted: saveRef.current.muted,
    bestTimeSec: saveRef.current.bestTimeSec,
  });
  const [tashHud, setTashHud] = useState<TashRabatHudSnapshot>({
    ...INITIAL_TASH_HUD,
    muted: saveRef.current.muted,
  });
  const [sunHud, setSunHud] = useState<SunBeamHudSnapshot>({
    ...INITIAL_SUN_HUD,
    muted: saveRef.current.muted,
  });
  const [jailooHud, setJailooHud] = useState<JailooHudSnapshot>({
    ...INITIAL_JAILOO_HUD,
    muted: saveRef.current.muted,
  });

  const touchControlsActive = resolveTouchControlsActive(controlMode, detectedTouch);

  useEffect(() => {
    const updateDevice = () => setDetectedTouch(detectBrowserTouchDevice());
    const mqCoarse = window.matchMedia?.('(pointer: coarse)');
    mqCoarse?.addEventListener?.('change', updateDevice);
    window.addEventListener('resize', updateDevice);
    return () => {
      mqCoarse?.removeEventListener?.('change', updateDevice);
      window.removeEventListener('resize', updateDevice);
    };
  }, []);

  useEffect(() => {
    spiralRef.current?.setTouchControlsEnabled(touchControlsActive);
    tashRef.current?.setTouchControlsEnabled(touchControlsActive);
    sunRef.current?.setTouchControlsEnabled(touchControlsActive);
    jailooRef.current?.setTouchControlsEnabled(touchControlsActive);
  }, [touchControlsActive]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const shouldForceMobile = params.get('testMobile') === '1';
    const initialTouch = shouldForceMobile
      ? true
      : resolveTouchControlsActive(saveRef.current.controlMode ?? 'auto', detectBrowserTouchDevice());

    if (shouldForceMobile) {
      setControlMode('touch');
    }

    setMode('title');
    container.replaceChildren();

    if (activeStage === 'jailoo') {
      const engine = new JailooEngine(
        container,
        saveRef.current.quality,
        saveRef.current.muted,
        saveRef.current.exposure ?? DEFAULT_EXPOSURE,
        {
          onHudUpdate: (snap) => {
            setJailooHud(snap);
            setMuted(snap.muted);
          },
          onModeChange: (nextMode) => setMode(nextMode),
        }
      );
      jailooRef.current = engine;
      engine.setTouchControlsEnabled(initialTouch);

      if (params.get('autostart') === '1') {
        engine.startNewRun(false);
      } else if (pendingStartStageRef.current === 'jailoo') {
        pendingStartStageRef.current = null;
        engine.startNewRun(!initialTouch);
      }

      return () => {
        engine.dispose();
        jailooRef.current = null;
        container.replaceChildren();
      };
    }

    if (activeStage === 'sulaiman') {
      const engine = new SunBeamEngine(
        container,
        saveRef.current.quality,
        saveRef.current.muted,
        saveRef.current.exposure ?? DEFAULT_EXPOSURE,
        {
          onHudUpdate: (snap) => {
            setSunHud(snap);
            setMuted(snap.muted);
          },
          onModeChange: (nextMode) => setMode(nextMode),
        }
      );
      sunRef.current = engine;
      engine.setTouchControlsEnabled(initialTouch);

      if (params.get('autostart') === '1') {
        engine.startNewRun(false);
      } else if (pendingStartStageRef.current === 'sulaiman') {
        pendingStartStageRef.current = null;
        engine.startNewRun(!initialTouch);
      }

      return () => {
        engine.dispose();
        sunRef.current = null;
        container.replaceChildren();
      };
    }

    if (activeStage === 'tashrabat') {
      const engine = new TashRabatEngine(
        container,
        saveRef.current.quality,
        saveRef.current.muted,
        saveRef.current.exposure ?? DEFAULT_EXPOSURE,
        {
          onHudUpdate: (snap) => {
            setTashHud(snap);
            setMuted(snap.muted);
          },
          onModeChange: (nextMode) => setMode(nextMode),
        }
      );
      tashRef.current = engine;
      engine.setTouchControlsEnabled(initialTouch);

      if (params.get('autostart') === '1') {
        engine.startNewRun(false, params.get('spawnRoom'));
      } else if (pendingStartStageRef.current === 'tashrabat') {
        pendingStartStageRef.current = null;
        engine.startNewRun(!initialTouch);
      }

      return () => {
        engine.dispose();
        tashRef.current = null;
        container.replaceChildren();
      };
    }

    const engine = new SpiralDescentEngine(
      container,
      saveRef.current.quality,
      saveRef.current.muted,
      saveRef.current.bestTimeSec,
      {
        exposure: saveRef.current.exposure ?? DEFAULT_EXPOSURE,
        ambientLevel: DEFAULT_AMBIENT_LEVEL,
        fogDensity: DEFAULT_FOG_DENSITY,
      },
      {
        onHudUpdate: (snap) => {
          setSpiralHud(snap);
          setMuted(snap.muted);
        },
        onModeChange: (nextMode) => setMode(nextMode),
        onExitReached: (elapsedSec) => {
          const best =
            saveRef.current.bestTimeSec === null
              ? elapsedSec
              : Math.min(saveRef.current.bestTimeSec, elapsedSec);
          const next = {
            ...saveRef.current,
            buranaCleared: true,
            bestTimeSec: best,
          };
          saveRef.current = next;
          writeSave(next);
          setCleared(true);
        },
      }
    );
    spiralRef.current = engine;
    engine.setTouchControlsEnabled(initialTouch);

    if (params.get('autostart') === '1') {
      const testNear = params.get('testAlbasty') === '1' ? 0.62 : undefined;
      const lowNicheSpawn =
        params.get('testLowNiche') === '1' ? NICHES[NICHES.length - 2] : undefined;
      engine.startNewRun(false, testNear, lowNicheSpawn);
      if (params.get('testScreamer') === '1') {
        setTimeout(() => engine.triggerTestScreamer(), 350);
      }
    } else if (pendingStartStageRef.current === 'burana') {
      pendingStartStageRef.current = null;
      engine.startNewRun(!initialTouch);
    }

    return () => {
      engine.dispose();
      spiralRef.current = null;
      container.replaceChildren();
    };
  }, [activeStage]);

  const handleSelectStage = (nextStage: PlayableStage) => {
    pendingStartStageRef.current = null;
    if (nextStage === activeStage) return;
    setActiveStage(nextStage);
  };

  const handleStart = () => {
    const requestLock = !touchControlsActive;
    if (activeStage === 'jailoo') {
      jailooRef.current?.startNewRun(requestLock);
    } else if (activeStage === 'sulaiman') {
      sunRef.current?.startNewRun(requestLock);
    } else if (activeStage === 'tashrabat') {
      tashRef.current?.startNewRun(requestLock);
    } else {
      spiralRef.current?.startNewRun(requestLock);
    }
  };

  const handleStartStage = (target: PlayableStage) => {
    if (target === activeStage) {
      handleStart();
      return;
    }
    pendingStartStageRef.current = target;
    setActiveStage(target);
  };

  const handleSetMode = (nextMode: GameMode) => {
    if (activeStage === 'jailoo') {
      jailooRef.current?.setMode(nextMode);
    } else if (activeStage === 'sulaiman') {
      sunRef.current?.setMode(nextMode);
    } else if (activeStage === 'tashrabat') {
      tashRef.current?.setMode(nextMode);
    } else {
      spiralRef.current?.setMode(nextMode);
    }
  };

  const handleLanguage = (lang: Language) => {
    setLanguage(lang);
    const next = { ...saveRef.current, language: lang };
    saveRef.current = next;
    writeSave(next);
  };

  const handleQuality = (q: GraphicsQuality) => {
    setQuality(q);
    spiralRef.current?.applyQuality(q);
    tashRef.current?.applyQuality(q);
    sunRef.current?.applyQuality(q);
    jailooRef.current?.applyQuality(q);
    const next = { ...saveRef.current, quality: q };
    saveRef.current = next;
    writeSave(next);
  };

  const handleExposure = (val: number) => {
    setExposure(val);
    spiralRef.current?.setExposure(val);
    tashRef.current?.setExposure(val);
    sunRef.current?.setExposure(val);
    jailooRef.current?.setExposure(val);
    const next = { ...saveRef.current, exposure: val };
    saveRef.current = next;
    writeSave(next);
  };

  const handleControlMode = (nextMode: ControlModePreference) => {
    setControlMode(nextMode);
    const next = { ...saveRef.current, controlMode: nextMode };
    saveRef.current = next;
    writeSave(next);
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    spiralRef.current?.setMuted(nextMuted);
    tashRef.current?.setMuted(nextMuted);
    sunRef.current?.setMuted(nextMuted);
    jailooRef.current?.setMuted(nextMuted);
    const next = { ...saveRef.current, muted: nextMuted };
    saveRef.current = next;
    writeSave(next);
  };

  const handleTouchMove = useCallback((strafe: number, forward: number) => {
    spiralRef.current?.setVirtualMove(strafe, forward);
    tashRef.current?.setVirtualMove(strafe, forward);
    sunRef.current?.setVirtualMove(strafe, forward);
    jailooRef.current?.setVirtualMove(strafe, forward);
  }, []);

  const handleTouchLook = useCallback((dx: number, dy: number) => {
    spiralRef.current?.applyLookDelta(dx, dy);
    tashRef.current?.applyLookDelta(dx, dy);
    sunRef.current?.applyLookDelta(dx, dy);
    jailooRef.current?.applyLookDelta(dx, dy);
  }, []);

  const handleTouchSprint = useCallback((sprinting: boolean) => {
    spiralRef.current?.setVirtualSprint(sprinting);
    tashRef.current?.setVirtualSprint(sprinting);
    sunRef.current?.setVirtualSprint(sprinting);
    jailooRef.current?.setVirtualSprint(sprinting);
  }, []);

  const handleTouchBreath = useCallback((holding: boolean) => {
    spiralRef.current?.setHoldingBreath(holding);
  }, []);

  const handleTouchCrouch = useCallback(() => {
    spiralRef.current?.toggleCrouch();
    tashRef.current?.toggleCrouch();
    sunRef.current?.toggleCrouch();
    jailooRef.current?.toggleCrouch();
  }, []);

  const handleTouchFlashlight = useCallback(() => {
    spiralRef.current?.toggleFlashlight();
    tashRef.current?.toggleFlashlight();
    sunRef.current?.toggleFlashlight();
  }, []);

  const handleTouchInteract = useCallback((held: boolean) => {
    tashRef.current?.setVirtualInteract(held);
    jailooRef.current?.setVirtualInteract(held);
    if (held) sunRef.current?.toggleInteract();
  }, []);

  const handleTouchThrowRock = useCallback(() => {
    sunRef.current?.throwRock();
  }, []);

  const isKy = language === 'ky';
  const isTash = activeStage === 'tashrabat';
  const isSun = activeStage === 'sulaiman';
  const isJailoo = activeStage === 'jailoo';

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#060c18]">
      <div ref={mountRef} className="fixed inset-0 w-full h-full overflow-hidden" />

      {mode === 'title' && (
        <TitleScreen
          stage={activeStage}
          language={language}
          quality={quality}
          cleared={cleared}
          touchControlsActive={touchControlsActive}
          onSelectStage={handleSelectStage}
          onStart={handleStart}
          onStartStage={handleStartStage}
          onChangeLanguage={handleLanguage}
          onChangeQuality={handleQuality}
        />
      )}

      {mode === 'playing' && (
        <>
          {isJailoo ? (
            <JailooHud
              hud={jailooHud}
              language={language}
              touchControlsActive={touchControlsActive}
              onToggleMute={handleToggleMute}
              onOpenPause={() => handleSetMode('paused')}
            />
          ) : isSun ? (
            <SunBeamHud
              hud={sunHud}
              language={language}
              touchControlsActive={touchControlsActive}
              onToggleMute={handleToggleMute}
              onOpenPause={() => handleSetMode('paused')}
            />
          ) : isTash ? (
            <TashRabatHud
              hud={tashHud}
              language={language}
              touchControlsActive={touchControlsActive}
              onToggleMute={handleToggleMute}
              onOpenPause={() => handleSetMode('paused')}
            />
          ) : (
            <SpiralHudOverlay
              hud={spiralHud}
              language={language}
              touchControlsActive={touchControlsActive}
              onToggleMute={handleToggleMute}
              onOpenPause={() => handleSetMode('paused')}
            />
          )}

          {touchControlsActive &&
            !(isJailoo || isSun ? false : isTash ? tashHud.screamerActive : spiralHud.screamerActive) && (
              <MobileTouchControls
                language={language}
                crouching={
                  isJailoo
                    ? jailooHud.crouching
                    : isSun
                      ? sunHud.crouching
                      : isTash
                        ? tashHud.crouching
                        : spiralHud.crouching
                }
                holdingBreath={isJailoo || isSun || isTash ? false : spiralHud.holdingBreath}
                flashlightOn={
                  isJailoo
                    ? jailooHud.emberPct > 0
                    : isSun
                      ? sunHud.candleOn
                      : isTash
                        ? tashHud.flashlightOn
                        : spiralHud.flashlightOn
                }
                inLowNiche={isJailoo || isSun ? false : isTash ? tashHud.underLowDoor : spiralHud.inLowNiche}
                showFlashlight={!isJailoo}
                showBreath={!isJailoo && !isSun && !isTash}
                onMoveChange={handleTouchMove}
                onLookDelta={handleTouchLook}
                onSprintChange={handleTouchSprint}
                onBreathChange={handleTouchBreath}
                onToggleCrouch={handleTouchCrouch}
                onToggleFlashlight={handleTouchFlashlight}
                onInteractChange={isJailoo || isSun || isTash ? handleTouchInteract : undefined}
                onThrowRock={isSun ? handleTouchThrowRock : undefined}
                rocksLeft={isSun ? sunHud.rocksLeft : undefined}
                highlightInteract={
                  isJailoo
                    ? jailooHud.lookingDown
                    : isSun
                      ? Boolean(sunHud.nearMirrorLabelRu || sunHud.turningMirrorLabelRu)
                      : isTash && Boolean(tashHud.prompt && tashHud.prompt.action !== 'door_locked_empty')
                }
              />
            )}
        </>
      )}

      {mode === 'paused' && (
        <PauseModal
          language={language}
          quality={quality}
          exposure={exposure}
          controlMode={controlMode}
          detectedTouch={detectedTouch}
          muted={muted}
          onResume={() => handleSetMode('playing')}
          onRestart={handleStart}
          onToTitle={() => handleSetMode('title')}
          onChangeLanguage={handleLanguage}
          onChangeQuality={handleQuality}
          onChangeExposure={handleExposure}
          onChangeControlMode={handleControlMode}
          onToggleMute={handleToggleMute}
        />
      )}

      {isJailoo && mode === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#080a10]/84 p-3 sm:p-4">
          <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto p-5 sm:p-7 kyrgyz-panel rounded-sm text-center border-[#e6a455]/60">
            <CornerFiligree className="absolute top-2 left-2 w-6 h-6 pointer-events-none" />
            <CornerFiligree className="absolute top-2 right-2 w-6 h-6 -scale-x-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 left-2 w-6 h-6 -scale-y-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 right-2 w-6 h-6 -scale-100 pointer-events-none" />

            <h2 className="font-display text-4xl font-semibold text-[#ffd894]">
              {isKy ? 'Чоң эненин боз үйүнө жеттиңиз' : 'Вы дошли до юрты бабушки'}
            </h2>
            <p className="mt-3 text-sm text-[#e0d3bc] leading-relaxed">
              {isKy
                ? '1-бөлүк аяктады: түнкү жайлоодон чокту өчүрбөй алып өттүңүз. Кийинки кадамда Жалмогуз кемпир кошулат.'
                : 'Часть 1 пройдена: вы донесли тлеющий уголь через туманный луг. Дальше здесь появится Жалмогуз кемпир.'}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2 py-4 border-y border-[#e6a455]/28">
              <div>
                <div className="text-[11px] text-[#b8aa92]">{isKy ? 'Чок' : 'Уголь'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#ffbe66]">
                  {jailooHud.emberPct}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b8aa92]">{isKy ? 'Убакыт' : 'Время'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#f3ead8]">
                  {formatTime(jailooHud.elapsedSec)}
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="kyrgyz-btn-primary w-full py-3 text-sm font-semibold rounded-sm cursor-pointer"
              >
                {isKy ? 'Кайра басуу' : 'Пройти снова'}
              </button>
              <button
                type="button"
                onClick={() => handleSetMode('title')}
                className="kyrgyz-btn-ghost w-full py-2.5 text-sm font-medium rounded-sm cursor-pointer"
              >
                {isKy ? 'Картага' : 'На карту'}
              </button>
            </div>
          </div>
        </div>
      )}

      {!isJailoo && !isSun && !isTash && mode === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0c0202]/88 p-3 sm:p-4">
          <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto p-5 sm:p-7 kyrgyz-panel rounded-sm text-center border-[#d94d3b]/45">
            <CornerFiligree className="absolute top-2 left-2 w-6 h-6 pointer-events-none" />
            <CornerFiligree className="absolute top-2 right-2 w-6 h-6 -scale-x-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 left-2 w-6 h-6 -scale-y-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 right-2 w-6 h-6 -scale-100 pointer-events-none" />

            <h2 className="font-display text-4xl font-semibold text-[#ff8778]">
              {isKy ? 'Албарсты сизди тапты' : 'Албарсты настигла вас'}
            </h2>
            <p className="mt-3 text-sm text-[#d6c9c5] leading-relaxed">
              {isKy
                ? 'Щелге жашынып, фонарды өчүрүп, демди [Пробел] менен кармап калыңыз.'
                : 'Прячьтесь в щелях стены, гасите фонарик и задерживайте дыхание [Пробел], когда слышите её шёпот.'}
            </p>

            <div className="mt-6 grid grid-cols-3 gap-2 py-4 border-y border-[#e04c3b]/25">
              <div>
                <div className="text-[11px] text-[#b2a4a1]">{isKy ? 'Кабат' : 'Этаж'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#f3ead8]">
                  {spiralHud.tier} / {spiralHud.totalTiers}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b2a4a1]">{isKy ? 'Убакыт' : 'Время'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#d49b4a]">
                  {formatTime(spiralHud.elapsedSec)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b2a4a1]">{isKy ? 'Жашынды' : 'Укрытий'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#f3ead8]">
                  {spiralHud.timesHidden}
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="kyrgyz-btn-primary w-full py-3 text-sm font-semibold rounded-sm cursor-pointer"
              >
                {isKy ? 'Кайра аракет кылуу' : 'Попробовать снова'}
              </button>
              <button
                type="button"
                onClick={() => handleSetMode('title')}
                className="kyrgyz-btn-ghost w-full py-2.5 text-sm font-medium rounded-sm cursor-pointer"
              >
                {isKy ? 'Башкы экранга' : 'На главный экран'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isSun && mode === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f0b06]/84 p-3 sm:p-4">
          <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto p-5 sm:p-7 kyrgyz-panel rounded-sm text-center border-[#f0be67]/60">
            <CornerFiligree className="absolute top-2 left-2 w-6 h-6 pointer-events-none" />
            <CornerFiligree className="absolute top-2 right-2 w-6 h-6 -scale-x-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 left-2 w-6 h-6 -scale-y-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 right-2 w-6 h-6 -scale-100 pointer-events-none" />

            <h2 className="font-display text-4xl font-semibold text-[#b8f1ff]">
              {isKy ? 'Дөө ташка айланды' : 'Дөө застыл в камне'}
            </h2>
            <p className="mt-3 text-sm text-[#e0d3bc] leading-relaxed">
              {isKy
                ? 'Сиз күн нурун 5 коло күзгүдөн өткөрүп, Дөөнү борбордук ороого алдап, асма кристаллдын жарыгы менен ташка айланттыңыз.'
                : 'Вы провели солнечный луч сквозь 5 бронзовых зеркал, заманили великана Дөө в центр ямы и навсегда обратили его в камень лучом кристалла.'}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2 py-4 border-y border-[#7fd6f5]/28">
              <div>
                <div className="text-[11px] text-[#b8aa92]">{isKy ? 'Күзгүлөр' : 'Зеркала'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#9eeeff]">
                  {sunHud.mirrorsLit} / {sunHud.totalMirrors}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b8aa92]">{isKy ? 'Убакыт' : 'Время'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#f3ead8]">
                  {formatTime(sunHud.elapsedSec)}
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="kyrgyz-btn-primary w-full py-3 text-sm font-semibold rounded-sm cursor-pointer"
              >
                {isKy ? 'Кайра өтүү' : 'Пройти снова'}
              </button>
              <button
                type="button"
                onClick={() => handleSetMode('title')}
                className="kyrgyz-btn-ghost w-full py-2.5 text-sm font-medium rounded-sm cursor-pointer"
              >
                {isKy ? 'Башкы экранга' : 'На карту'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isSun && mode === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d0202]/88 p-3 sm:p-4">
          <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto p-5 sm:p-7 kyrgyz-panel rounded-sm text-center border-[#d94d3b]/50">
            <CornerFiligree className="absolute top-2 left-2 w-6 h-6 pointer-events-none" />
            <CornerFiligree className="absolute top-2 right-2 w-6 h-6 -scale-x-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 left-2 w-6 h-6 -scale-y-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 right-2 w-6 h-6 -scale-100 pointer-events-none" />

            <h2 className="font-display text-4xl font-semibold text-[#ff8778]">
              {isKy ? 'Дөө сизди кармап алды' : 'Дөө настиг вас'}
            </h2>
            <p className="mt-3 text-sm text-[#d6c9c5] leading-relaxed">
              {isKy
                ? 'Акырын эңкейип [C] басыңыз. Таш ыргытып [G] Дөөнү алыска же борбордук ороого алдаңыз.'
                : 'Двигайтесь тихо вприсядку [C], бросайте камни [G], чтобы увести Дөө от зеркал или заманить его в центр ямы.'}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2 py-4 border-y border-[#e04c3b]/25">
              <div>
                <div className="text-[11px] text-[#b2a4a1]">{isKy ? 'Күзгүлөр' : 'Зеркала'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#f3ead8]">
                  {sunHud.mirrorsLit} / {sunHud.totalMirrors}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b2a4a1]">{isKy ? 'Убакыт' : 'Время'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#d49b4a]">
                  {formatTime(sunHud.elapsedSec)}
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="kyrgyz-btn-primary w-full py-3 text-sm font-semibold rounded-sm cursor-pointer"
              >
                {isKy ? 'Кайра аракет кылуу' : 'Попробовать снова'}
              </button>
              <button
                type="button"
                onClick={() => handleSetMode('title')}
                className="kyrgyz-btn-ghost w-full py-2.5 text-sm font-medium rounded-sm cursor-pointer"
              >
                {isKy ? 'Башкы экранга' : 'На карту'}
              </button>
            </div>
          </div>
        </div>
      )}

      {!isJailoo && !isSun && !isTash && mode === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04070e]/84 p-3 sm:p-4">
          <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto p-5 sm:p-7 kyrgyz-panel rounded-sm text-center">
            <CornerFiligree className="absolute top-2 left-2 w-6 h-6 pointer-events-none" />
            <CornerFiligree className="absolute top-2 right-2 w-6 h-6 -scale-x-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 left-2 w-6 h-6 -scale-y-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 right-2 w-6 h-6 -scale-100 pointer-events-none" />

            <h2 className="font-display text-4xl font-semibold text-[#f3e2bc]">
              {isKy ? 'Сиз чыгып кеттиңиз' : 'Вы вышли из башни'}
            </h2>
            <p className="mt-3 text-sm text-[#cfc6b5] leading-relaxed">
              {isKy
                ? '18 кабаттан аман өтүп, Албарстыдан качып кутулдуңуз.'
                : 'Вы преодолели все 18 этажей и спаслись от Албарсты.'}
            </p>

            <div className="mt-6 grid grid-cols-3 gap-2 py-4 border-y border-[#d49b4a]/22">
              <div>
                <div className="text-[11px] text-[#a9a294]">{isKy ? 'Убакыт' : 'Время'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#f3ead8]">
                  {formatTime(spiralHud.elapsedSec)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#a9a294]">{isKy ? 'Мыкты' : 'Лучшее'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#d49b4a]">
                  {formatTime(spiralHud.bestTimeSec ?? spiralHud.elapsedSec)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#a9a294]">{isKy ? 'Жашынды' : 'Укрытий'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#f3ead8]">
                  {spiralHud.timesHidden}
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="kyrgyz-btn-primary w-full py-3 text-sm font-semibold rounded-sm cursor-pointer"
              >
                {isKy ? 'Кайра түшүү' : 'Спуститься снова'}
              </button>
              <button
                type="button"
                onClick={() => handleSetMode('title')}
                className="kyrgyz-btn-ghost w-full py-2.5 text-sm font-medium rounded-sm cursor-pointer"
              >
                {isKy ? 'Башкы экранга' : 'На главный экран'}
              </button>
            </div>
          </div>
        </div>
      )}
      {isTash && mode === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f0b06]/82 p-3 sm:p-4">
          <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto p-5 sm:p-7 kyrgyz-panel rounded-sm text-center border-[#f0be67]/60">
            <CornerFiligree className="absolute top-2 left-2 w-6 h-6 pointer-events-none" />
            <CornerFiligree className="absolute top-2 right-2 w-6 h-6 -scale-x-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 left-2 w-6 h-6 -scale-y-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 right-2 w-6 h-6 -scale-100 pointer-events-none" />

            <h2 className="font-display text-4xl font-semibold text-[#ffe0a3]">
              {isKy ? 'Таң атып, эшик ачылды' : 'Рассвет над Таш-Рабатом'}
            </h2>
            <p className="mt-3 text-sm text-[#e0d3bc] leading-relaxed">
              {isKy
                ? 'Сиз түндүктүн 4 бөлүгүн чогултуп, таңкы жарыкка чыктыңыз.'
                : 'Вы собрали все 4 части расколотого тундука и вышли навстречу рассвету.'}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2 py-4 border-y border-[#d49b4a]/28">
              <div>
                <div className="text-[11px] text-[#b8aa92]">{isKy ? 'Түндүк' : 'Тундук'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#ffd27c]">
                  {tashHud.shardsInserted} / 4
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b8aa92]">{isKy ? 'Убакыт' : 'Время'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#f3ead8]">
                  {formatTime(tashHud.elapsedSec)}
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="kyrgyz-btn-primary w-full py-3 text-sm font-semibold rounded-sm cursor-pointer"
              >
                {isKy ? 'Кайра ойноо' : 'Пройти снова'}
              </button>
              <button
                type="button"
                onClick={() => handleSetMode('title')}
                className="kyrgyz-btn-ghost w-full py-2.5 text-sm font-medium rounded-sm cursor-pointer"
              >
                {isKy ? 'Башкы экранга' : 'На главный экран'}
              </button>
            </div>
          </div>
        </div>
      )}
      {isTash && mode === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d0202]/88 p-3 sm:p-4">
          <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto p-5 sm:p-7 kyrgyz-panel rounded-sm text-center border-[#d94d3b]/50">
            <CornerFiligree className="absolute top-2 left-2 w-6 h-6 pointer-events-none" />
            <CornerFiligree className="absolute top-2 right-2 w-6 h-6 -scale-x-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 left-2 w-6 h-6 -scale-y-100 pointer-events-none" />
            <CornerFiligree className="absolute bottom-2 right-2 w-6 h-6 -scale-100 pointer-events-none" />

            <h2 className="font-display text-4xl font-semibold text-[#ff8778]">
              {isKy ? 'Жез тырмак сизди кармады' : 'Жез тырмак настигла вас'}
            </h2>
            <p className="mt-3 text-sm text-[#d6c9c5] leading-relaxed">
              {isKy
                ? 'Келилердеги шкафка жашынып, фонарды өчүрүңүз [F]. Уктап жатканда акырын эңкейип [C] жакындаңыз.'
                : 'Прячьтесь в шкафах келий и гасите фонарик [F]. Крадитесь вприсядку [C], пока она спит у очага.'}
            </p>

            <div className="mt-6 grid grid-cols-3 gap-2 py-4 border-y border-[#e04c3b]/25">
              <div>
                <div className="text-[11px] text-[#b2a4a1]">{isKy ? 'Түндүк' : 'Тундук'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#f3ead8]">
                  {tashHud.shardsFound} / 4
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b2a4a1]">{isKy ? 'Убакыт' : 'Время'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#d49b4a]">
                  {formatTime(tashHud.elapsedSec)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b2a4a1]">{isKy ? 'Жашынды' : 'Укрытий'}</div>
                <div className="mt-1 font-mono-num text-lg text-[#f3ead8]">
                  {tashHud.timesHidden}
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="kyrgyz-btn-primary w-full py-3 text-sm font-semibold rounded-sm cursor-pointer"
              >
                {isKy ? 'Кайра аракет кылуу' : 'Попробовать снова'}
              </button>
              <button
                type="button"
                onClick={() => handleSetMode('title')}
                className="kyrgyz-btn-ghost w-full py-2.5 text-sm font-medium rounded-sm cursor-pointer"
              >
                {isKy ? 'Башкы экранга' : 'На главный экран'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
