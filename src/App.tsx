import { useCallback, useEffect, useRef, useState } from 'react';
import { SpiralDescentEngine, SpiralHudSnapshot } from './game/spiralEngine';
import { TashRabatEngine, TashRabatHudSnapshot } from './game/tashRabatEngine';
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
  return 'tashrabat';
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
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const spiralRef = useRef<SpiralDescentEngine | null>(null);
  const tashRef = useRef<TashRabatEngine | null>(null);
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
      }

      return () => {
        engine.dispose();
        tashRef.current = null;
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
    }

    return () => {
      engine.dispose();
      spiralRef.current = null;
    };
  }, [activeStage]);

  const handleSelectStage = (nextStage: PlayableStage) => {
    if (nextStage === activeStage) return;
    setActiveStage(nextStage);
  };

  const handleStart = () => {
    if (activeStage === 'tashrabat') {
      tashRef.current?.startNewRun(true);
    } else {
      spiralRef.current?.startNewRun(true);
    }
  };

  const handleSetMode = (nextMode: GameMode) => {
    if (activeStage === 'tashrabat') {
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
    const next = { ...saveRef.current, quality: q };
    saveRef.current = next;
    writeSave(next);
  };

  const handleExposure = (val: number) => {
    setExposure(val);
    spiralRef.current?.setExposure(val);
    tashRef.current?.setExposure(val);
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
    const next = { ...saveRef.current, muted: nextMuted };
    saveRef.current = next;
    writeSave(next);
  };

  const handleTouchMove = useCallback((strafe: number, forward: number) => {
    spiralRef.current?.setVirtualMove(strafe, forward);
    tashRef.current?.setVirtualMove(strafe, forward);
  }, []);

  const handleTouchLook = useCallback((dx: number, dy: number) => {
    spiralRef.current?.applyLookDelta(dx, dy);
    tashRef.current?.applyLookDelta(dx, dy);
  }, []);

  const handleTouchSprint = useCallback((sprinting: boolean) => {
    spiralRef.current?.setVirtualSprint(sprinting);
    tashRef.current?.setVirtualSprint(sprinting);
  }, []);

  const handleTouchBreath = useCallback((holding: boolean) => {
    spiralRef.current?.setHoldingBreath(holding);
  }, []);

  const handleTouchCrouch = useCallback(() => {
    spiralRef.current?.toggleCrouch();
    tashRef.current?.toggleCrouch();
  }, []);

  const handleTouchFlashlight = useCallback(() => {
    spiralRef.current?.toggleFlashlight();
    tashRef.current?.toggleFlashlight();
  }, []);

  const isKy = language === 'ky';
  const isTash = activeStage === 'tashrabat';

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#060c18]">
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {mode === 'title' && (
        <TitleScreen
          stage={activeStage}
          language={language}
          quality={quality}
          cleared={cleared}
          onSelectStage={handleSelectStage}
          onStart={handleStart}
          onChangeLanguage={handleLanguage}
          onChangeQuality={handleQuality}
        />
      )}

      {mode === 'playing' && (
        <>
          {isTash ? (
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

          {touchControlsActive && (isTash || !spiralHud.screamerActive) && (
            <MobileTouchControls
              language={language}
              crouching={isTash ? tashHud.crouching : spiralHud.crouching}
              holdingBreath={isTash ? false : spiralHud.holdingBreath}
              flashlightOn={isTash ? tashHud.flashlightOn : spiralHud.flashlightOn}
              inLowNiche={isTash ? tashHud.underLowDoor : spiralHud.inLowNiche}
              onMoveChange={handleTouchMove}
              onLookDelta={handleTouchLook}
              onSprintChange={handleTouchSprint}
              onBreathChange={handleTouchBreath}
              onToggleCrouch={handleTouchCrouch}
              onToggleFlashlight={handleTouchFlashlight}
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

      {!isTash && mode === 'gameover' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0c0202]/88 p-4">
          <div className="relative w-full max-w-md p-7 kyrgyz-panel rounded-sm text-center border-[#d94d3b]/45">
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

      {!isTash && mode === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04070e]/84 p-4">
          <div className="relative w-full max-w-md p-7 kyrgyz-panel rounded-sm text-center">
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
    </main>
  );
}
