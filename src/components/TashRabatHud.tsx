import React from 'react';
import { TashRabatHudSnapshot } from '../game/tashRabatEngine';
import { TUNDUK_SHARD_ORDER, TUNDUK_TOTAL_SHARDS } from '../game/tashRabatItems';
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

const ARM_ANGLES = [45, 135, 225, 315]; // diagonal X angle matching the Kyrgyz flag Tunduk

const TundukBadge: React.FC<{
  shards: TashRabatHudSnapshot['shards'];
  found: number;
  inserted: number;
  doorOpen: boolean;
  isKy: boolean;
}> = ({ shards, found, inserted, doorOpen, isKy }) => (
  <div className="mt-2 inline-flex items-center gap-2.5 px-2.5 py-1.5 bg-[#090c12]/84 border border-[#d49b4a]/28 rounded-sm">
    <svg width="26" height="26" viewBox="0 0 40 40" className="shrink-0" aria-hidden="true">
      <circle cx="20" cy="20" r="16" fill="none" stroke="rgba(236,228,212,0.16)" strokeWidth="1.5" />
      {TUNDUK_SHARD_ORDER.map((id, idx) => {
        const st = shards[id];
        const color =
          st === 'inserted'
            ? '#e23b2e'
            : st === 'carried'
              ? '#b44034'
              : 'rgba(236,228,212,0.22)';
        const rot = ARM_ANGLES[idx];
        return (
          <g key={id} transform={`rotate(${rot} 20 20)`}>
            {/* 90-deg outer hoop arc centered at top (-43°..+43°) */}
            <path
              d="M9.1 8.3 A16 16 0 0 1 30.9 8.3"
              fill="none"
              stroke={color}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {/* 3 parallel chamgarak rods meeting the center 3x3 lattice */}
            <line x1="17.2" y1="4.4" x2="17.2" y2="22.8" stroke={color} strokeWidth="1.2" />
            <line x1="20" y1="4.0" x2="20" y2="22.8" stroke={color} strokeWidth="1.2" />
            <line x1="22.8" y1="4.4" x2="22.8" y2="22.8" stroke={color} strokeWidth="1.2" />
            {/* Signature carved cross-tie bar binding the 3 rods */}
            <path
              d="M15 9.6 L18 8.6 L20 10.6 L22 8.6 L25 9.6 L22 10.8 L20 9.0 L18 10.8 Z"
              fill={color}
            />
          </g>
        );
      })}
    </svg>
    <div className="text-[11px] leading-tight">
      <div className="font-mono-num text-[#f3ead8] font-medium">
        {isKy ? 'Түндүк' : 'Тундук'} {inserted}/{TUNDUK_TOTAL_SHARDS}
        {found > inserted && (
          <span className="ml-1.5 text-[#f0bf68]">
            (+{found - inserted})
          </span>
        )}
      </div>
      {doorOpen && (
        <div className="text-[10px] text-[#ffd484]">
          {isKy ? 'Башкы эшик ачык' : 'Дверь открыта'}
        </div>
      )}
    </div>
  </div>
);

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
    hud.roomNumber !== null && !hud.inPit
      ? isKy
        ? `${hud.roomNumber}-бөлмө`
        : `Пом. ${hud.roomNumber}`
      : null;
  const floorLabel = FLOOR_LABELS[hud.floor][language];
  const toast = isKy ? hud.toastKy : hud.toastRu;
  const prompt = hud.prompt;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Subtle atmospheric / dread vignette */}
      <div
        className="fixed inset-0 pointer-events-none"
        aria-hidden="true"
        style={{
          background: hud.screamerActive
            ? `radial-gradient(circle, rgba(160,20,14,${0.25 + hud.screamerFlash * 0.35}) 10%, rgba(18,2,2,0.92) 95%)`
            : hud.jezState === 'chase' || hud.jezState === 'peek'
              ? 'radial-gradient(circle, transparent 30%, rgba(56,8,6,0.72) 100%)'
              : hud.inPit
                ? 'radial-gradient(circle, transparent 28%, rgba(1,2,6,0.82) 100%)'
                : 'radial-gradient(circle, transparent 42%, rgba(2,5,12,0.58) 100%)',
        }}
      />

      {/* Wooden slatted wardrobe peek overlay when hiding inside a cell closet */}
      {hud.hiding && !hud.screamerActive && (
        <div className="fixed inset-0 pointer-events-none flex flex-col justify-between" aria-hidden="true">
          <div className="h-[34%] w-full bg-[#090605]/94 border-b-4 border-[#2e1b12]" />
          <div className="relative flex-1 flex justify-between overflow-hidden">
            <div className="w-[10%] h-full bg-[#090605]/94 border-r-2 border-[#2e1b12]" />
            {hud.clawsSlitActive && (
              <svg
                viewBox="0 0 800 220"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full z-10 pointer-events-none"
              >
                <defs>
                  <linearGradient id="copperClawL" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#3b2010" />
                    <stop offset="68%" stopColor="#b86b35" />
                    <stop offset="100%" stopColor="#ffd7a3" />
                  </linearGradient>
                  <linearGradient id="copperClawR" x1="100%" y1="0%" x2="0%" y2="0%">
                    <stop offset="0%" stopColor="#3b2010" />
                    <stop offset="68%" stopColor="#b86b35" />
                    <stop offset="100%" stopColor="#ffd7a3" />
                  </linearGradient>
                </defs>
                {/* Left copper talons prying inward through the wardrobe slit */}
                <path d="M55,22 Q165,30 232,74 Q160,52 55,48 Z" fill="url(#copperClawL)" stroke="#261209" strokeWidth="2" />
                <path d="M48,76 Q190,82 268,118 Q182,102 48,104 Z" fill="url(#copperClawL)" stroke="#261209" strokeWidth="2" />
                <path d="M50,136 Q182,134 252,158 Q174,154 50,164 Z" fill="url(#copperClawL)" stroke="#261209" strokeWidth="2" />
                <path d="M62,186 Q155,180 214,196 Q152,196 62,208 Z" fill="url(#copperClawL)" stroke="#261209" strokeWidth="2" />
                {/* Right copper talons reaching from the opposite gap */}
                <path d="M745,26 Q635,34 568,78 Q640,56 745,52 Z" fill="url(#copperClawR)" stroke="#261209" strokeWidth="2" />
                <path d="M752,82 Q612,86 534,122 Q618,106 752,108 Z" fill="url(#copperClawR)" stroke="#261209" strokeWidth="2" />
                <path d="M750,142 Q618,138 548,164 Q626,158 750,168 Z" fill="url(#copperClawR)" stroke="#261209" strokeWidth="2" />
              </svg>
            )}
            <div className="w-[10%] h-full bg-[#090605]/94 border-l-2 border-[#2e1b12]" />
          </div>
          <div className="h-[36%] w-full bg-[#090605]/94 border-t-4 border-[#2e1b12]" />
        </div>
      )}

      {/* Top-Left: Room name + compact 4-segment Tunduk emblem + touch-safe status stack */}
      <div
        className="fixed top-4 left-4 right-[104px] sm:top-5 sm:left-5 flex flex-col items-start gap-1.5"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingLeft: 'env(safe-area-inset-left)',
        }}
      >
        <div>
          <div className="font-display text-lg sm:text-xl font-semibold text-[#f3ead8] leading-tight hud-text-shadow">
            Таш-Рабат
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#d6cec0] hud-text-shadow">
            {numberLabel && <span className="text-[#d49b4a] font-semibold">{numberLabel}</span>}
            {numberLabel && <span aria-hidden="true">·</span>}
            <span>{roomTitle}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#9cb1cc]">{floorLabel}</span>
          </div>
        </div>
        <TundukBadge
          shards={hud.shards}
          found={hud.shardsFound}
          inserted={hud.shardsInserted}
          doorOpen={hud.doorOpen}
          isKy={isKy}
        />
        {hud.jezState === 'sleep' && (
          <div className="text-[11px] font-medium text-[#e8be74] hud-text-shadow">
            {hud.shards.hearth === 'world'
              ? isKy
                ? 'Жез тырмак очок жанында уктап жатат'
                : 'Жез тырмак спит у очага'
              : isKy
                ? 'Жез тырмак уктап жатат'
                : 'Жез тырмак спит'}
          </div>
        )}
        {touchControlsActive && (
          <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#090c12]/84 border border-[#d49b4a]/22 rounded-sm">
            <FlashlightIcon on={hud.flashlightOn} className="w-4 h-4 shrink-0" />
            <div className="flex items-center gap-1.5 text-[10.5px] text-[#d6cec0]">
              <span className={hud.flashlightOn ? 'text-[#f3d58e] font-medium' : 'text-[#9aa0ab]'}>
                {hud.flashlightOn
                  ? isKy
                    ? 'Фонарь күйүк'
                    : 'Фонарик вкл'
                  : isKy
                    ? 'Фонарь өчүк'
                    : 'Фонарик выкл'}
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
        )}
      </div>

      {/* Top-Center: Transient pickup / insert notification */}
      {toast && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 text-center z-20 ${
            touchControlsActive
              ? 'bottom-[180px] [@media(max-height:460px)]:top-4 [@media(max-height:460px)]:bottom-auto max-w-[calc(100%-32px)]'
              : 'top-5 max-w-[min(420px,calc(100%-220px))]'
          }`}
        >
          <div className="inline-block px-3.5 py-1.5 bg-[#14100a]/92 border border-[#d49b4a]/65 text-xs font-medium text-[#f7e2b5] rounded-sm">
            {toast}
          </div>
        </div>
      )}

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
        <div
          className={`w-1.5 h-1.5 rounded-full ${
            prompt && prompt.action !== 'door_locked_empty'
              ? 'bg-[#f5cb75]'
              : 'bg-[#ece4d4]/50'
          }`}
        />
      </div>

      {/* Bottom-edge Interaction Prompt (keeps center viewport completely clear for the well face!) */}
      {prompt && (() => {
        const clamped = Math.min(1, Math.max(0, prompt.progress));
        const pct = Math.round(clamped * 100);
        const radius = 16;
        const circumference = 2 * Math.PI * radius;
        const dashOffset = circumference * (1 - clamped);
        const hideLabelWhilePulling = hud.pullingWell && prompt.action === 'pull_well';

        return (
          <div
            className={`fixed left-1/2 -translate-x-1/2 max-w-[min(360px,calc(100%-32px))] text-center ${
              touchControlsActive
                ? 'bottom-[138px] [@media(max-height:460px)]:bottom-6'
                : 'bottom-12'
            }`}
          >
            {prompt.holdRequired ? (
              <div className="inline-flex items-center gap-3">
                <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
                  <svg
                    width="40"
                    height="40"
                    viewBox="0 0 40 40"
                    className="-rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx="20"
                      cy="20"
                      r={radius}
                      fill="rgba(9,12,18,0.62)"
                      stroke="rgba(236,228,212,0.2)"
                      strokeWidth="2.6"
                    />
                    <circle
                      cx="20"
                      cy="20"
                      r={radius}
                      fill="none"
                      stroke="#e6ad55"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                    />
                  </svg>
                  <span className="absolute font-mono-num text-xs font-semibold text-[#f7e2b5] hud-text-shadow">
                    E
                  </span>
                </div>
                <div className="text-left leading-tight">
                  {!hideLabelWhilePulling && (
                    <div className="text-xs font-medium text-[#f5dfb0] hud-text-shadow">
                      {isKy ? prompt.labelKy : prompt.labelRu}
                    </div>
                  )}
                  <div className="font-mono-num text-[11px] text-[#e6ad55] hud-text-shadow">
                    {clamped > 0
                      ? `${pct}%`
                      : isKy
                        ? 'Кармап туруңуз'
                        : 'Удерживайте'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#f5dfb0] hud-text-shadow">
                {prompt.action !== 'door_exit' && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-semibold bg-[#d49b4a] text-[#14100a] rounded-[2px]">
                    E
                  </span>
                )}
                <span>{isKy ? prompt.labelKy : prompt.labelRu}</span>
              </div>
            )}
          </div>
        );
      })()}

      {/* Desktop Bottom-Left: Compact Flashlight & Stance indicator */}
      {!touchControlsActive && (
        <div className="fixed bottom-5 left-5 flex items-center gap-3 px-3 py-2 bg-[#090c12]/84 border border-[#d49b4a]/22 rounded-sm">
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
      )}

      {/* Bottom-Center: Low doorway crouch cue or subtle look hint */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 max-w-md text-center ${
          touchControlsActive
            ? 'bottom-[178px] [@media(max-height:460px)]:bottom-14 w-[calc(100%-32px)]'
            : 'bottom-5 w-[calc(100%-340px)]'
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
                ? 'Көрүү үчүн басыңыз · WASD басуу · E аракет · C/Ctrl эңкейүү · F фонарь'
                : 'Кликните для обзора · WASD ходьба · E действие · C/Ctrl присед · F фонарик'}
            </div>
          )
        )}
      </div>
    </div>
  );
};
