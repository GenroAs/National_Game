import React, { useEffect, useRef, useState } from 'react';
import { Wind, Zap } from 'lucide-react';
import { Language } from '../game/types';
import { FlashlightIcon } from './KyrgyzIcons';

interface MobileTouchControlsProps {
  language: Language;
  crouching: boolean;
  holdingBreath: boolean;
  flashlightOn: boolean;
  inLowNiche: boolean;
  showFlashlight?: boolean;
  showBreath?: boolean;
  rocksLeft?: number;
  onMoveChange: (strafe: number, forward: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onSprintChange: (sprinting: boolean) => void;
  onBreathChange: (holding: boolean) => void;
  onToggleCrouch: () => void;
  onToggleFlashlight: () => void;
  onInteractChange?: (held: boolean) => void;
  onThrowRock?: () => void;
  highlightInteract?: boolean;
}

export const MobileTouchControls: React.FC<MobileTouchControlsProps> = ({
  language,
  crouching,
  holdingBreath,
  flashlightOn,
  inLowNiche,
  showFlashlight = true,
  showBreath = true,
  rocksLeft,
  onMoveChange,
  onLookDelta,
  onSprintChange,
  onBreathChange,
  onToggleCrouch,
  onToggleFlashlight,
  onInteractChange,
  onThrowRock,
  highlightInteract = false,
}) => {
  const isKy = language === 'ky';
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprinting, setSprinting] = useState(false);

  const stickPointerId = useRef<number | null>(null);
  const stickCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const stickRadiusRef = useRef<number>(36);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const onMoveChangeRef = useRef(onMoveChange);
  const onSprintChangeRef = useRef(onSprintChange);
  const onBreathChangeRef = useRef(onBreathChange);
  const onInteractChangeRef = useRef(onInteractChange);

  onMoveChangeRef.current = onMoveChange;
  onSprintChangeRef.current = onSprintChange;
  onBreathChangeRef.current = onBreathChange;
  onInteractChangeRef.current = onInteractChange;

  useEffect(() => {
    const resetAll = () => {
      stickPointerId.current = null;
      lookPointerId.current = null;
      setKnob({ x: 0, y: 0 });
      setSprinting(false);
      onMoveChangeRef.current(0, 0);
      onSprintChangeRef.current(false);
      onBreathChangeRef.current(false);
      onInteractChangeRef.current?.(false);
    };
    window.addEventListener('blur', resetAll);
    return () => {
      window.removeEventListener('blur', resetAll);
      resetAll();
    };
  }, []);

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickPointerId.current !== null) return;
    const rect = e.currentTarget.getBoundingClientRect();
    stickCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    stickRadiusRef.current = Math.max(28, rect.width * 0.34);
    stickPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const updateStick = (clientX: number, clientY: number) => {
    const maxR = stickRadiusRef.current;
    const dx = clientX - stickCenter.current.x;
    const dy = clientY - stickCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const scale = dist > maxR ? maxR / dist : 1;
    const kx = dx * scale;
    const ky = dy * scale;
    setKnob({ x: kx, y: ky });
    const strafe = kx / maxR;
    const forward = -ky / maxR;
    onMoveChange(Math.abs(strafe) < 0.08 ? 0 : strafe, Math.abs(forward) < 0.08 ? 0 : forward);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointerId.current) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointerId.current) return;
    e.stopPropagation();
    stickPointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onMoveChange(0, 0);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    lookPointerId.current = null;
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Touch drag zone for camera look (sits below HUD top-right Pause/Mute z-30 buttons) */}
      <div
        data-testid="mobile-look-zone"
        className="fixed inset-0 z-10 pointer-events-auto touch-none"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Bottom-Left: Analog Movement Joystick */}
      <div
        data-testid="mobile-joystick"
        className="fixed bottom-4 left-4 sm:bottom-5 sm:left-5 [@media(max-height:460px)]:bottom-3 [@media(max-height:460px)]:left-4 z-20 w-[98px] h-[98px] sm:w-[112px] sm:h-[112px] [@media(max-height:460px)]:w-[94px] [@media(max-height:460px)]:h-[94px] rounded-full bg-[#090c12]/72 border border-[#d49b4a]/45 pointer-events-auto touch-none flex items-center justify-center"
        style={{ marginBottom: 'env(safe-area-inset-bottom)', marginLeft: 'env(safe-area-inset-left)' }}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
      >
        <div className="w-[70%] h-[70%] rounded-full border border-[#ece4d4]/14 pointer-events-none" />
        <div
          className="absolute w-10 h-10 sm:w-12 sm:h-12 [@media(max-height:460px)]:w-10 [@media(max-height:460px)]:h-10 rounded-full bg-[#d49b4a]/80 border border-[#f5dfa8]/90 pointer-events-none"
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Bottom-Right: Tactile Horror Action Cluster (stage-aware so unused buttons never clutter narrow screens) */}
      <div
        className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 [@media(max-height:460px)]:bottom-3 [@media(max-height:460px)]:right-4 z-20 flex flex-col items-end gap-2 sm:gap-2.5 pointer-events-auto touch-none"
        style={{ marginBottom: 'env(safe-area-inset-bottom)', marginRight: 'env(safe-area-inset-right)' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Top row: Stage-relevant action buttons */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {onInteractChange && (
            <button
              type="button"
              data-testid="mobile-btn-interact"
              aria-label={isKy ? 'Аракет' : 'Действие'}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                onInteractChange(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onInteractChange(false);
              }}
              onPointerCancel={() => onInteractChange(false)}
              onPointerLeave={() => onInteractChange(false)}
              className={`w-[52px] h-[52px] sm:w-[54px] sm:h-[54px] [@media(max-height:460px)]:w-[50px] [@media(max-height:460px)]:h-[50px] rounded-full border flex flex-col items-center justify-center text-[8.5px] sm:text-[9.5px] font-semibold transition-colors touch-none ${
                highlightInteract
                  ? 'bg-[#b37829]/95 border-[#ffe2a3] text-[#151008]'
                  : 'bg-[#090c12]/82 border-[#d49b4a]/45 text-[#e6cf9d]'
              }`}
            >
              <span className="text-[15px] leading-none font-mono-num">E</span>
              <span className="mt-0.5 leading-none">{isKy ? 'Алуу' : 'Действ.'}</span>
            </button>
          )}
          {onThrowRock && (
            <button
              type="button"
              data-testid="mobile-btn-rock"
              aria-label={isKy ? 'Таш ыргытуу' : 'Бросить камень'}
              disabled={(rocksLeft ?? 0) <= 0}
              onPointerDown={(e) => {
                e.stopPropagation();
                onThrowRock();
              }}
              className={`w-[48px] h-[48px] sm:w-[54px] sm:h-[54px] [@media(max-height:460px)]:w-[46px] [@media(max-height:460px)]:h-[46px] rounded-full border flex flex-col items-center justify-center text-[9.5px] sm:text-[10px] font-medium transition-colors touch-none ${
                (rocksLeft ?? 0) > 0
                  ? 'bg-[#090c12]/82 border-[#b5c2d4]/42 text-[#e0e6f0]'
                  : 'bg-[#090c12]/55 border-[#ece4d4]/15 text-[#777f8c]'
              }`}
            >
              <span className="text-[13px] leading-none font-mono-num">{rocksLeft ?? 0}</span>
              <span className="mt-0.5 leading-none">{isKy ? 'Таш' : 'Камень'}</span>
            </button>
          )}
          {showFlashlight && (
            <button
              type="button"
              data-testid="mobile-btn-flashlight"
              aria-label={isKy ? 'Фонарь' : 'Фонарик'}
              aria-pressed={flashlightOn}
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleFlashlight();
              }}
              className={`w-[48px] h-[48px] sm:w-[54px] sm:h-[54px] [@media(max-height:460px)]:w-[46px] [@media(max-height:460px)]:h-[46px] rounded-full border flex flex-col items-center justify-center text-[9.5px] sm:text-[10px] font-medium transition-colors touch-none ${
                flashlightOn
                  ? 'bg-[#2a2112]/90 border-[#d49b4a] text-[#f6d992]'
                  : 'bg-[#090c12]/82 border-[#ece4d4]/25 text-[#c7bfb0]'
              }`}
            >
              <FlashlightIcon on={flashlightOn} className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
              <span className="mt-0.5 leading-none">{isKy ? 'Жарык' : 'Свет'}</span>
            </button>
          )}
        </div>

        {/* Bottom row: Sprint, Crouch & optional Hold-Breath */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            data-testid="mobile-btn-sprint"
            aria-label={isKy ? 'Чуркоо' : 'Бег'}
            aria-pressed={sprinting}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              setSprinting(true);
              onSprintChange(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setSprinting(false);
              onSprintChange(false);
            }}
            onPointerCancel={() => {
              setSprinting(false);
              onSprintChange(false);
            }}
            onPointerLeave={() => {
              if (sprinting) {
                setSprinting(false);
                onSprintChange(false);
              }
            }}
            className={`w-[48px] h-[48px] sm:w-[54px] sm:h-[54px] [@media(max-height:460px)]:w-[46px] [@media(max-height:460px)]:h-[46px] rounded-full border flex flex-col items-center justify-center text-[9.5px] sm:text-[10px] font-medium transition-colors touch-none ${
              sprinting
                ? 'bg-[#361614]/92 border-[#e05b4c] text-[#ffd4cc]'
                : 'bg-[#090c12]/82 border-[#ece4d4]/25 text-[#d6cec0]'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span className="mt-0.5 leading-none">{isKy ? 'Чуркоо' : 'Бег'}</span>
          </button>

          <button
            type="button"
            data-testid="mobile-btn-crouch"
            aria-label={isKy ? 'Эңкейүү' : 'Присесть'}
            aria-pressed={crouching}
            disabled={crouching && inLowNiche}
            onPointerDown={(e) => {
              e.stopPropagation();
              onToggleCrouch();
            }}
            className={`w-[50px] h-[50px] sm:w-[56px] sm:h-[56px] [@media(max-height:460px)]:w-[48px] [@media(max-height:460px)]:h-[48px] rounded-full border flex flex-col items-center justify-center text-[9.5px] sm:text-[10px] font-medium transition-colors touch-none ${
              crouching
                ? 'bg-[#2a2011]/92 border-[#d99b52] text-[#f5d89e]'
                : 'bg-[#090c12]/82 border-[#ece4d4]/28 text-[#dcd4c4]'
            } ${crouching && inLowNiche ? 'opacity-65' : ''}`}
          >
            <span className="text-[14px] leading-none font-bold">{crouching ? '▼' : '▬'}</span>
            <span className="mt-1 leading-none">{isKy ? 'Эңкей' : 'Присед'}</span>
          </button>

          {showBreath && (
            <button
              type="button"
              data-testid="mobile-btn-breath"
              aria-label={isKy ? 'Демди кармоо' : 'Задержать дыхание'}
              aria-pressed={holdingBreath}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                onBreathChange(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onBreathChange(false);
              }}
              onPointerCancel={() => onBreathChange(false)}
              onPointerLeave={() => {
                if (holdingBreath) onBreathChange(false);
              }}
              className={`w-[56px] h-[56px] sm:w-[64px] sm:h-[64px] [@media(max-height:460px)]:w-[54px] [@media(max-height:460px)]:h-[54px] rounded-full border flex flex-col items-center justify-center text-[9.5px] sm:text-[10px] font-semibold transition-colors touch-none ${
                holdingBreath
                  ? 'bg-[#10263e]/95 border-[#7ba6de] text-[#cfe4ff]'
                  : 'bg-[#090c12]/86 border-[#7ba6de]/55 text-[#c8dcf7]'
              }`}
            >
              <Wind className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="mt-0.5 leading-none">{isKy ? 'Дем' : 'Дыхание'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
