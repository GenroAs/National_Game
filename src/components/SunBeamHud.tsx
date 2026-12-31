import React from 'react';
import { SunBeamHudSnapshot } from '../game/sunBeamEngine';
import { Language } from '../game/types';
import { PauseIcon, SoundIcon } from './KyrgyzIcons';

interface SunBeamHudProps {
  hud: SunBeamHudSnapshot;
  language: Language;
  touchControlsActive: boolean;
  onToggleMute: () => void;
  onOpenPause: () => void;
}

export const SunBeamHud: React.FC<SunBeamHudProps> = ({
  hud,
  language,
  touchControlsActive,
  onToggleMute,
  onOpenPause,
}) => {
  const isKy = language === 'ky';
  const showPetrify = hud.dooPetrifyPct > 1 && !hud.dooPetrified;
  const ringPct = showPetrify ? hud.dooPetrifyPct : Math.round(Math.min(1, Math.max(0, hud.sealCharge)) * 100);
  const ringR = 16;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - ringPct / 100);
  const dangerNear = hud.dooDist < 6.5 && !hud.dooPetrified;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Deep cave horror vignette — darkens further under clouds or reddens when Döö closes in */}
      <div
        className="fixed inset-0 pointer-events-none transition-opacity duration-300"
        aria-hidden="true"
        style={{
          background: hud.jumpscareAlpha > 0.02
            ? `radial-gradient(circle, rgba(90,12,8,0.22) 20%, rgba(45,4,2,0.92) 100%)`
            : dangerNear
              ? 'radial-gradient(circle, transparent 26%, rgba(42,6,4,0.88) 100%)'
              : hud.cloudActive
                ? 'radial-gradient(circle, transparent 20%, rgba(0,1,4,0.94) 100%)'
                : 'radial-gradient(circle, transparent 30%, rgba(0,1,5,0.84) 100%)',
        }}
      />

      {/* Top-Left: Stage title & clean unboxed readout */}
      <div
        className="fixed top-4 left-4 right-[104px] sm:top-5 sm:left-5 flex flex-col items-start gap-1"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingLeft: 'env(safe-area-inset-left)',
        }}
      >
        <div className="font-display text-lg sm:text-xl font-semibold text-[#f3ead8] leading-tight hud-text-shadow">
          {isKy ? 'Күн нуру' : 'Солнечный луч'}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#d6cec0] hud-text-shadow">
          <span className="text-[#d49b4a] font-semibold">
            {isKy ? hud.hallNameKy : hud.hallNameRu}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {isKy
              ? `Күзгүлөр: ${hud.mirrorsLit}/${hud.totalMirrors}`
              : `Зеркала: ${hud.mirrorsLit}/${hud.totalMirrors}`}
          </span>
          {hud.cloudActive && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#8ea6c7] font-medium">
                {isKy ? 'Булут күндү жапты' : 'Облако закрыло солнце'}
              </span>
            </>
          )}
          {hud.dooPetrified && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#9beeff] font-medium">
                {isKy ? 'Дөө ташка айланды' : 'Дөө окаменел'}
              </span>
            </>
          )}
        </div>
        {touchControlsActive && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#d6cec0] hud-text-shadow">
            <span className={hud.candleOn ? 'text-[#f3c575] font-medium' : 'text-[#888f9a]'}>
              {hud.candleOn
                ? isKy
                  ? 'Шам күйүк'
                  : 'Свеча'
                : isKy
                  ? 'Шам өчүк'
                  : 'Темнота'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#e3d7c3] font-medium">
              {isKy ? `Таш: ${hud.rocksLeft}` : `Камни: ${hud.rocksLeft}`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#f3ead8] font-medium">
              {hud.crouching ? (isKy ? 'Эңкейип' : 'Присев') : isKy ? 'Туруп' : 'Стоя'}
            </span>
          </div>
        )}
      </div>

      {/* Top-Right: Mute & Pause */}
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

      {/* Minimal Center Dot */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div
          className={`w-1.5 h-1.5 rounded-full ${
            hud.nearMirrorLabelRu || hud.turningMirrorLabelRu
              ? 'bg-[#ffd37c]'
              : 'bg-[#ece4d4]/48'
          }`}
        />
      </div>

      {/* Crisp event notice (candle snuffed, mirror knocked, no rocks) */}
      {(hud.noticeRu || hud.noticeKy) && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 max-w-[calc(100%-32px)] text-center hud-text-shadow ${
            touchControlsActive
              ? 'bottom-[178px] [@media(max-height:460px)]:top-4 [@media(max-height:460px)]:bottom-auto'
              : 'top-20'
          }`}
        >
          <div className="text-sm font-medium text-[#ffbfa0]">
            {isKy ? hud.noticeKy : hud.noticeRu}
          </div>
        </div>
      )}

      {/* Bottom-edge Crystal / Döö Petrification Ring */}
      {!hud.dooPetrified && (showPetrify || hud.sealCharge > 0.05) && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 flex items-center gap-2.5 ${
            touchControlsActive
              ? 'bottom-[172px] [@media(max-height:460px)]:top-12 [@media(max-height:460px)]:bottom-auto'
              : 'bottom-20'
          }`}
        >
          <svg width="40" height="40" viewBox="0 0 40 40" className="-rotate-90" aria-hidden="true">
            <circle
              cx="20"
              cy="20"
              r={ringR}
              fill="rgba(9,12,18,0.55)"
              stroke="rgba(236,228,212,0.2)"
              strokeWidth="2.6"
            />
            <circle
              cx="20"
              cy="20"
              r={ringR}
              fill="none"
              stroke={showPetrify ? '#9beeff' : '#ffd078'}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeDasharray={ringC}
              strokeDashoffset={ringOffset}
            />
          </svg>
          <div className="text-left leading-tight hud-text-shadow">
            <div className="text-xs font-medium text-[#b5f0ff]">
              {showPetrify
                ? isKy
                  ? 'Дөө ташка айланууда!'
                  : 'Дөө превращается в камень!'
                : hud.dooInPit
                  ? isKy
                    ? 'Кристалл кубатталууда'
                    : 'Кристалл бьёт в яму'
                  : isKy
                    ? 'Дөөнү борбордук ороого алда'
                    : 'Заманите Дөө в центр ямы'}
            </div>
            <div className="font-mono-num text-[11px] text-[#7edcff]">{ringPct}%</div>
          </div>
        </div>
      )}

      {/* Bottom-edge Interaction Hint */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 max-w-[calc(100%-32px)] text-center ${
          touchControlsActive
            ? 'bottom-[138px] [@media(max-height:460px)]:bottom-5'
            : 'bottom-12'
        }`}
      >
        {hud.turningMirrorLabelRu ? (
          <div className="inline-flex flex-col items-center gap-1.5 hud-text-shadow">
            <div className="flex items-center gap-2 text-xs font-medium text-[#ffe1a6]">
              <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-semibold bg-[#d49b4a] text-[#14100a] rounded-[2px]">
                E
              </span>
              <span>
                {touchControlsActive
                  ? isKy
                    ? `${hud.turningMirrorLabelKy} · Джойстик менен буруңуз`
                    : `${hud.turningMirrorLabelRu} · Влево/вправо джойстиком`
                  : isKy
                    ? `${hud.turningMirrorLabelKy} · Чычкан же A/D — акырын буруу`
                    : `${hud.turningMirrorLabelRu} · Мышь или A/D — медленный поворот`}
              </span>
            </div>
            {/* Whisper-thin bronze creak loudness line */}
            <div className="w-40 h-[2px] bg-[#ece4d4]/18 rounded-full overflow-hidden">
              <div
                className={`h-full ${hud.turnNoiseLevel > 0.55 ? 'bg-[#ff7452]' : 'bg-[#e6ad55]'}`}
                style={{ width: `${Math.round(hud.turnNoiseLevel * 100)}%` }}
              />
            </div>
          </div>
        ) : hud.nearMirrorLabelRu ? (
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#f5dfb0] hud-text-shadow">
            <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-semibold bg-[#d49b4a] text-[#14100a] rounded-[2px]">
              E
            </span>
            <span>{isKy ? 'Күзгүнү буруу' : 'Повернуть зеркало'}</span>
          </div>
        ) : hud.dooPetrified ? (
          <div className="text-xs font-medium text-[#b5f0ff] hud-text-shadow">
            {isKy ? 'Дөө түбөлүккө ташка айланды!' : 'Великан Дөө застыл в камне!'}
          </div>
        ) : (
          !touchControlsActive &&
          !hud.pointerLocked && (
            <div className="text-[11px] text-[#c9c0b0]/82 hud-text-shadow">
              {isKy
                ? 'WASD басуу · E күзгү · G таш · F шам · C эңкейүү'
                : 'Кликните для обзора · WASD ходьба · E зеркало · G камень · F свеча · C присед'}
            </div>
          )
        )}
      </div>

      {/* Desktop Bottom-Left: Minimal Candle, Rocks & Stance indicator */}
      {!touchControlsActive && (
        <div className="fixed bottom-5 left-5 flex items-center gap-2 text-[11px] text-[#d6cec0] hud-text-shadow">
          <span className={hud.candleOn ? 'text-[#f3c575] font-medium' : 'text-[#888f9a]'}>
            {hud.candleOn
              ? isKy
                ? 'Шам күйүп турат [F]'
                : 'Свеча [F]'
              : isKy
                ? 'Шам өчүк [F]'
                : 'Темнота [F]'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-[#e3d7c3] font-medium">
            {isKy ? `Таш: ${hud.rocksLeft} [G]` : `Камни: ${hud.rocksLeft} [G]`}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-[#f3ead8] font-medium">
            {hud.crouching ? (isKy ? 'Эңкейип' : 'Присев') : isKy ? 'Туруп' : 'Стоя'}
          </span>
        </div>
      )}
    </div>
  );
};
