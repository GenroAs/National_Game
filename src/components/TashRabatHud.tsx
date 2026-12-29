import React from 'react';
import { TashRabatHudSnapshot } from '../game/tashRabatEngine';
import { Language } from '../game/types';
import { FlashlightIcon, PauseIcon, SoundIcon } from './KyrgyzIcons';

interface TashRabatHudProps {
  hud: TashRabatHudSnapshot;
  language: Language;
  touchControlsActive: boolean;
  onToggleMute: () => void;
  onOpenPause: () => void;
}

const FLOOR_LABELS: Record<'stone' | 'gravel' | 'earth', { ru: string; ky: string }> = {
  stone: { ru: 'Каменные плиты', ky: 'Таш плиталар' },
  gravel: { ru: 'Щебень', ky: 'Шагыл таш' },
  earth: { ru: 'Земляной пол', ky: 'Топурак пол' },
};

export const TashRabatHud: React.FC<TashRabatHudProps> = ({
  hud,
  language,
  touchControlsActive,
  onToggleMute,
  onOpenPause,
}) => {
  const isKy = language === 'ky';
  const roomTitle = isKy ? hud.roomNameKy : hud.roomNameRu;
  const numberLabel =
    hud.roomNumber !== null
      ? isKy
        ? `${hud.roomNumber}-бөлмө`
        : `Пом. ${hud.roomNumber}`
      : null;
  const floorLabel = FLOOR_LABELS[hud.floor][language];

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Subtle atmospheric vignette */}
      <div
        className="fixed inset-0 pointer-events-none"
        aria-hidden="true"
        style={{
          background: 'radial-gradient(circle, transparent 42%, rgba(2,5,12,0.58) 100%)',
        }}
      />

      {/* Top-Left: Stage & current blueprint room name + floor surface */}
      <div className="fixed top-5 left-5 max-w-[calc(100%-120px)]">
        <div className="font-display text-xl font-semibold text-[#f3ead8] leading-tight hud-text-shadow">
          {isKy ? 'Таш-Рабат' : 'Таш-Рабат'}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#d6cec0] hud-text-shadow">
          {numberLabel && <span className="text-[#d49b4a] font-semibold">{numberLabel}</span>}
          {numberLabel && <span aria-hidden="true">·</span>}
          <span>{roomTitle}</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#9cb1cc]">{floorLabel}</span>
        </div>
      </div>

      {/* Top-Right: Mute & Pause (sits cleanly above mobile touch look zone) */}
      <div className="fixed top-5 right-5 z-30 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={
            hud.muted
              ? isKy
                ? 'Үн өчүк'
                : 'Звук выключен'
              : isKy
                ? 'Үн күйүк'
                : 'Звук включён'
          }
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

      {/* Compact Flashlight & Stance indicator */}
      <div
        className={`fixed left-5 flex items-center gap-3 px-3 py-2 bg-[#090c12]/84 border border-[#d49b4a]/22 rounded-sm ${
          touchControlsActive ? 'top-[74px]' : 'bottom-5'
        }`}
      >
        <FlashlightIcon on={hud.flashlightOn} className="w-5 h-5 shrink-0" />
        <div className="flex items-center gap-2 text-[11px] text-[#d6cec0]">
          <span className={hud.flashlightOn ? 'text-[#f3d58e] font-medium' : 'text-[#9aa0ab]'}>
            {hud.flashlightOn
              ? isKy
                ? 'Фонарь күйүк [F]'
                : 'Фонарик вкл [F]'
              : isKy
                ? 'Фонарь өчүк [F]'
                : 'Фонарик выкл [F]'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-[#f3ead8] font-medium">
            {hud.crouching
              ? isKy
                ? 'Эңкейип'
                : 'Присев'
              : isKy
                ? 'Туруп'
                : 'Стоя'}
          </span>
        </div>
      </div>

      {/* Bottom-Center: Low doorway crouch cue or subtle look hint */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 max-w-md text-center ${
          touchControlsActive ? 'top-[122px] w-[calc(100%-32px)]' : 'bottom-5 w-[calc(100%-340px)]'
        }`}
      >
        {hud.blockedByLowDoor ? (
          <div className="inline-block px-3.5 py-1.5 bg-[#1b160d]/92 border border-[#d99b52]/75 text-xs font-medium text-[#f5d89e] rounded-sm">
            {touchControlsActive
              ? isKy
                ? 'Жапыз эшик — «Эңкей» баскычын басыңыз'
                : 'Низкий проём — нажмите «Присед»'
              : isKy
                ? 'Жапыз эшик — эңкейиңиз [C / Ctrl]'
                : 'Низкий проём — присядьте [C / Ctrl]'}
          </div>
        ) : (
          !touchControlsActive &&
          !hud.pointerLocked && (
            <div className="text-[11px] text-[#c9c0b0]/82 hud-text-shadow">
              {isKy
                ? 'Көрүү үчүн басыңыз · WASD басуу · C/Ctrl эңкейүү · F фонарь'
                : 'Кликните для обзора · WASD ходьба · C/Ctrl присед · F фонарик'}
            </div>
          )
        )}
      </div>
    </div>
  );
};
