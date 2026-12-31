import React from 'react';
import { SpiralHudSnapshot } from '../game/spiralEngine';
import { Language } from '../game/types';
import { FlashlightIcon, PauseIcon, SoundIcon } from './KyrgyzIcons';

interface SpiralHudProps {
  hud: SpiralHudSnapshot;
  language: Language;
  touchControlsActive: boolean;
  onToggleMute: () => void;
  onOpenPause: () => void;
}

export const SpiralHudOverlay: React.FC<SpiralHudProps> = ({
  hud,
  language,
  touchControlsActive,
  onToggleMute,
  onOpenPause,
}) => {
  const isKy = language === 'ky';
  const tierText =
    hud.tier === 0
      ? isKy
        ? 'Чыгыш'
        : 'Выход'
      : isKy
        ? `${hud.tier}-кабат / ${hud.totalTiers}`
        : `Этаж ${hud.tier} из ${hud.totalTiers}`;

  const dangerFactor =
    hud.albastyMode === 'screamer'
      ? 1
      : hud.albastyMode === 'chase'
        ? 0.78
        : hud.albastyDist < 10
          ? Math.max(0, 1 - hud.albastyDist / 10) * 0.45
          : 0;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Atmospheric vignette + rising crimson dread when Albasty approaches */}
      <div
        className="fixed inset-0 pointer-events-none transition-opacity duration-150"
        aria-hidden="true"
        style={{
          background: hud.inNiche
            ? 'radial-gradient(circle, transparent 22%, rgba(0,0,0,0.88) 88%)'
            : 'radial-gradient(circle, transparent 38%, rgba(2,4,8,0.62) 100%)',
        }}
      />

      {dangerFactor > 0.05 && !hud.screamerActive && (
        <div
          className="fixed inset-0 pointer-events-none"
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle, transparent 36%, rgba(160,18,12,${dangerFactor.toFixed(2)}) 100%)`,
          }}
        />
      )}

      {/* Full-screen jumpscare screamer flash strobe */}
      {hud.screamerActive && (
        <div
          className="fixed inset-0 pointer-events-none z-40"
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle, rgba(255,40,20,${(hud.screamerFlash * 0.42).toFixed(2)}) 0%, rgba(120,0,0,${(hud.screamerFlash * 0.85).toFixed(2)}) 100%)`,
          }}
        />
      )}

      {/* Top-Left: Floor, progress & touch-safe status stack */}
      <div
        className="fixed top-4 left-4 right-[104px] sm:top-5 sm:left-5 flex flex-col items-start gap-2"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingLeft: 'env(safe-area-inset-left)',
        }}
      >
        <div>
          <div className="font-display text-lg sm:text-xl font-semibold text-[#f3ead8] leading-tight hud-text-shadow">
            {isKy ? 'Бурана мунарасы' : 'Башня Бурана'}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#d6cec0] hud-text-shadow">
            <span>{tierText}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{hud.progressPct}%</span>
            {hud.inNiche && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#f0c06c] font-semibold">
                  {hud.holdingBreath
                    ? isKy
                      ? 'Жашындыңыз (тынч)'
                      : 'В щели (тихо)'
                    : touchControlsActive
                      ? isKy
                        ? 'Щель — «Дем»!'
                        : 'В щели — «Дыхание»!'
                      : isKy
                        ? 'Щель — [Пробел]!'
                        : 'В щели — [Пробел]!'}
                </span>
              </>
            )}
          </div>
        </div>

        {touchControlsActive && (
          <div className="flex flex-col gap-1 px-2.5 py-1.5 min-w-[152px] max-w-[205px] bg-[#090c12]/86 border border-[#d49b4a]/22 rounded-sm">
            <div className="flex items-center gap-2">
              <FlashlightIcon on={hud.flashlightOn} className="w-4 h-4 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-[10.5px] text-[#e3dac8]">
                  <span>{isKy ? 'Фонарь' : 'Фонарик'}</span>
                  <span className="font-mono-num">{hud.battery}%</span>
                </div>
                <div className="mt-0.5 h-1.5 w-full bg-[#171b22] overflow-hidden border border-[#ece4d4]/12">
                  <div
                    className="h-full transition-[width] duration-150"
                    style={{
                      width: `${hud.battery}%`,
                      backgroundColor: hud.battery < 20 ? '#cf5b49' : '#d49b4a',
                    }}
                  />
                </div>
              </div>
            </div>
            {(hud.holdingBreath || hud.breath < 98) && (
              <div>
                <div className="flex items-center justify-between text-[10.5px] text-[#b9d2ec]">
                  <span>{isKy ? 'Дем' : 'Дыхание'}</span>
                  <span className="font-mono-num">{hud.breath}%</span>
                </div>
                <div className="mt-0.5 h-1.5 w-full bg-[#171b22] overflow-hidden border border-[#ece4d4]/12">
                  <div
                    className="h-full transition-[width] duration-100"
                    style={{
                      width: `${hud.breath}%`,
                      backgroundColor: hud.breath < 25 ? '#cf5b49' : '#7ba6de',
                    }}
                  />
                </div>
              </div>
            )}
            <div className="flex items-center gap-1.5 text-[10.5px] text-[#c7bfb0]">
              <span className="text-[#f3ead8] font-medium">
                {hud.holdingBreath
                  ? isKy
                    ? 'Дем кармалды'
                    : 'Дыхание задержано'
                  : hud.crouching
                    ? isKy
                      ? 'Эңкейип'
                      : 'Присев'
                    : isKy
                      ? 'Туруп'
                      : 'Стоя'}
              </span>
              {hud.onRottenStep && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#e3b86e]">
                    {isKy ? 'Чириген тактай' : 'Гнилые доски'}
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Top-Right: Compact utility buttons above touch look layer */}
      <div
        className="fixed top-4 right-4 sm:top-5 sm:right-5 z-30 flex items-center gap-2 pointer-events-auto"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingRight: 'env(safe-area-inset-right)',
        }}
      >
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={hud.muted ? (isKy ? 'Үн өчүк' : 'Звук выключен') : isKy ? 'Үн күйүк' : 'Звук включён'}
          className="w-10 h-10 rounded-sm bg-[#090c12]/85 border border-[#ece4d4]/22 flex items-center justify-center hover:border-[#d49b4a] transition-colors cursor-pointer"
        >
          <SoundIcon muted={hud.muted} />
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenPause();
          }}
          aria-label={isKy ? 'Тыным' : 'Пауза'}
          className="w-10 h-10 rounded-sm bg-[#090c12]/85 border border-[#ece4d4]/22 flex items-center justify-center hover:border-[#d49b4a] transition-colors cursor-pointer"
        >
          <PauseIcon />
        </button>
      </div>

      {/* Subtle Center Dot Crosshair */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="w-1 h-1 rounded-full bg-[#ece4d4]/50" />
      </div>

      {/* Desktop bottom-left Flashlight, Breath meter & Stance */}
      {!touchControlsActive && (
        <div className="fixed bottom-5 left-5 flex flex-col gap-2 px-3.5 py-2.5 min-w-[215px] bg-[#090c12]/86 border border-[#d49b4a]/22 rounded-sm">
          <div className="flex items-center gap-2.5">
            <FlashlightIcon on={hud.flashlightOn} className="w-5 h-5 shrink-0" />
            <div className="flex-1">
              <div className="flex items-center justify-between text-[11px] text-[#e3dac8]">
                <span>{isKy ? 'Фонарь' : 'Фонарик'}</span>
                <span className="font-mono-num">{hud.battery}%</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full bg-[#171b22] overflow-hidden border border-[#ece4d4]/12">
                <div
                  className="h-full transition-[width] duration-150"
                  style={{
                    width: `${hud.battery}%`,
                    backgroundColor: hud.battery < 20 ? '#cf5b49' : '#d49b4a',
                  }}
                />
              </div>
            </div>
          </div>

          {(hud.holdingBreath || hud.breath < 98) && (
            <div>
              <div className="flex items-center justify-between text-[11px] text-[#b9d2ec]">
                <span>{isKy ? 'Дем' : 'Дыхание'}</span>
                <span className="font-mono-num">{hud.breath}%</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full bg-[#171b22] overflow-hidden border border-[#ece4d4]/12">
                <div
                  className="h-full transition-[width] duration-100"
                  style={{
                    width: `${hud.breath}%`,
                    backgroundColor: hud.breath < 25 ? '#cf5b49' : '#7ba6de',
                  }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 text-[11px] text-[#c7bfb0]">
            <span className="text-[#f3ead8] font-medium">
              {hud.holdingBreath
                ? isKy
                  ? 'Дем кармалды'
                  : 'Дыхание задержано'
                : hud.crouching
                  ? isKy
                    ? 'Эңкейип'
                    : 'Присев'
                  : isKy
                    ? 'Туруп'
                    : 'Стоя'}
            </span>
            {hud.onRottenStep && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#e3b86e]">
                  {isKy ? 'Чириген тактай' : 'Гнилые доски'}
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Contextual status cue */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 max-w-md text-center ${
          touchControlsActive
            ? 'bottom-[138px] [@media(max-height:460px)]:top-4 [@media(max-height:460px)]:bottom-auto w-[calc(100%-32px)]'
            : 'bottom-5 w-[calc(100%-260px)] min-w-[200px]'
        }`}
      >
        {hud.albastyMode === 'chase' && !hud.screamerActive ? (
          <div className="inline-block px-3.5 py-1.5 bg-[#2a0707]/90 border border-[#e04c3b]/70 text-xs font-semibold text-[#ffd1c9] rounded-sm">
            {isKy
              ? 'АЛБАРСТЫ КУУП КЕЛЕТ — ЩЕЛГЕ ЖАШЫНЫҢЫЗ!'
              : 'АЛБАРСТЫ РЯДОМ — ПРЯЧЬТЕСЬ В ЩЕЛЬ!'}
          </div>
        ) : hud.blockedByLowLintel ? (
          <div className="inline-block px-3.5 py-1.5 bg-[#1b160d]/92 border border-[#d99b52]/75 text-xs font-medium text-[#f5d89e] rounded-sm">
            {touchControlsActive
              ? isKy
                ? 'Кирүү үчүн «Эңкей» баскычын басыңыз'
                : 'Нажмите «Присед», чтобы войти'
              : isKy
                ? 'Кирүү үчүн эңкейиңиз [Ctrl / C]'
                : 'Присядьте [Ctrl / C], чтобы войти'}
          </div>
        ) : (
          !touchControlsActive &&
          !hud.pointerLocked && (
            <div className="text-[11px] text-[#c9c0b0]/82 hud-text-shadow">
              {isKy
                ? 'Чычкан менен кароо · Шамал чыгыштан согот · [Ctrl/C] эңкейүү'
                : 'Кликните для обзора · Ветер от выхода · [Ctrl/C] присесть'}
            </div>
          )
        )}
      </div>
    </div>
  );
};
