import React from 'react';
import { JailooHudSnapshot } from '../game/jailooEngine';
import { Language } from '../game/types';
import { PauseIcon, SoundIcon } from './KyrgyzIcons';

interface JailooHudProps {
  hud: JailooHudSnapshot;
  language: Language;
  touchControlsActive: boolean;
  onToggleMute: () => void;
  onOpenPause: () => void;
}

export const JailooHud: React.FC<JailooHudProps> = ({
  hud,
  language,
  touchControlsActive,
  onToggleMute,
  onOpenPause,
}) => {
  const isKy = language === 'ky';
  const lowEmber = hud.emberPct < 38;
  const vignetteOpacity = Math.min(0.95, 0.56 + (1 - hud.emberPct / 100) * 0.38);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Night fog vignette closing in tightly as the ember fades */}
      <div
        className="fixed inset-0 pointer-events-none transition-opacity duration-200"
        aria-hidden="true"
        style={{
          background: lowEmber
            ? `radial-gradient(circle, transparent 18%, rgba(4, 2, 2, ${vignetteOpacity}) 100%)`
            : `radial-gradient(circle, transparent 34%, rgba(3, 6, 12, ${vignetteOpacity * 0.85}) 100%)`,
        }}
      />

      {/* Respawn blackout fade */}
      {hud.fadeAlpha > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none bg-[#03050a]"
          aria-hidden="true"
          style={{ opacity: hud.fadeAlpha }}
        />
      )}

      {/* Top-Left: Clean unboxed stage title & zone readout */}
      <div className="fixed top-5 left-5 max-w-[calc(100%-120px)]">
        <div className="font-display text-xl font-semibold text-[#f3ead8] leading-tight hud-text-shadow">
          {isKy ? 'Отту жеткир' : 'Донеси огонь'}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#d6cec0] hud-text-shadow">
          <span className="text-[#e6a455] font-semibold">
            {isKy ? hud.zoneNameKy : hud.zoneNameRu}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {isKy ? `Боз үйгө: ${hud.distanceToYurt} м` : `До юрты: ${hud.distanceToYurt} м`}
          </span>
        </div>
      </div>

      {/* Top-Right: Mute & Pause */}
      <div className="fixed top-5 right-5 z-30 flex items-center gap-2 pointer-events-auto">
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

      {/* Minimal center dot */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div
          className={`w-1.5 h-1.5 rounded-full ${
            hud.lookingDown ? 'bg-[#ffbe66]' : 'bg-[#ece4d4]/42'
          }`}
        />
      </div>

      {/* Event Notice */}
      {(hud.noticeRu || hud.noticeKy) && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 text-center hud-text-shadow ${
            touchControlsActive ? 'top-[76px]' : 'top-20'
          }`}
        >
          <div className="text-sm font-medium text-[#ffbfa0]">
            {isKy ? hud.noticeKy : hud.noticeRu}
          </div>
        </div>
      )}

      {/* Bottom contextual blow prompt */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 text-center hud-text-shadow ${
          touchControlsActive ? 'top-[132px]' : 'bottom-12'
        }`}
      >
        {hud.blowing ? (
          <div className="text-xs font-medium text-[#ffcf7c]">
            {isKy ? 'Чокту үйлөп жатасыз…' : 'Вы раздуваете уголь…'}
          </div>
        ) : hud.lookingDown ? (
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#f5dfb0]">
            <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-semibold bg-[#d49b4a] text-[#14100a] rounded-[2px]">
              E
            </span>
            <span>{isKy ? 'Чокту үйлөп жалбырттатуу' : 'Держите, чтобы раздуть уголь'}</span>
          </div>
        ) : lowEmber ? (
          <div className="text-xs font-medium text-[#ff9f68]">
            {isKy
              ? 'Ылдый карап, [E] басып чокту үйлөңүз'
              : 'Посмотрите вниз и держите [E], чтобы раздуть уголь'}
          </div>
        ) : (
          !touchControlsActive &&
          !hud.pointerLocked && (
            <div className="text-[11px] text-[#c9c0b0]/82">
              {isKy
                ? 'WASD басуу · Shift чуркоо · C акырын · Ылдый + E үйлөө'
                : 'Кликните для обзора · WASD ходьба · Shift бег · C тихо · Вниз + E раздуть'}
            </div>
          )
        )}
      </div>

      {/* Bottom-Left: Minimal ember warmth line + stance */}
      <div
        className={`fixed left-5 flex items-center gap-3 text-[11px] text-[#d6cec0] hud-text-shadow ${
          touchControlsActive ? 'bottom-28' : 'bottom-5'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className={lowEmber ? 'text-[#ff8a54] font-medium' : 'text-[#f3c575] font-medium'}>
            {isKy ? 'Чок' : 'Уголь'}
          </span>
          <div className="w-24 h-[3px] bg-[#ece4d4]/18 rounded-full overflow-hidden">
            <div
              className={`h-full transition-[width] duration-100 ${
                lowEmber ? 'bg-[#e8562b]' : hud.blowing ? 'bg-[#ffd982]' : 'bg-[#f09d3e]'
              }`}
              style={{ width: `${hud.emberPct}%` }}
            />
          </div>
          <span className="font-mono-num text-[#e6d5b8]">{hud.emberPct}%</span>
        </div>
        <span aria-hidden="true">·</span>
        <span className="text-[#f3ead8] font-medium">
          {hud.sprinting
            ? isKy
              ? 'Чуркоо'
              : 'Бег'
            : hud.crouching
              ? isKy
                ? 'Акырын'
                : 'Тихо'
              : isKy
                ? 'Басуу'
                : 'Шаг'}
        </span>
      </div>
    </div>
  );
};
