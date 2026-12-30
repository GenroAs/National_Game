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
  onMoveChange: (strafe: number, forward: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onSprintChange: (sprinting: boolean) => void;
  onBreathChange: (holding: boolean) => void;
  onToggleCrouch: () => void;
  onToggleFlashlight: () => void;
  onInteractChange?: (held: boolean) => void;
  highlightInteract?: boolean;
}

const STICK_MAX_RADIUS = 40;

export const MobileTouchControls: React.FC<MobileTouchControlsProps> = ({
  language,
  crouching,
  holdingBreath,
  flashlightOn,
  inLowNiche,
  onMoveChange,
  onLookDelta,
  onSprintChange,
  onBreathChange,
  onToggleCrouch,
  onToggleFlashlight,
  onInteractChange,
  highlightInteract = false,
}) => {
  const isKy = language === 'ky';
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprinting, setSprinting] = useState(false);

  const stickPointerId = useRef<number | null>(null);
  const stickCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const resetAll = () => {
      stickPointerId.current = null;
      lookPointerId.current = null;
      setKnob({ x: 0, y: 0 });
      setSprinting(false);
      onMoveChange(0, 0);
      onSprintChange(false);
      onBreathChange(false);
    };
    window.addEventListener('blur', resetAll);
    return () => {
      window.removeEventListener('blur', resetAll);
      resetAll();
    };
  }, [onMoveChange, onSprintChange, onBreathChange]);

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickPointerId.current !== null) return;
    const rect = e.currentTarget.getBoundingClientRect();
    stickCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    stickPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const updateStick = (clientX: number, clientY: number) => {
    const dx = clientX - stickCenter.current.x;
    const dy = clientY - stickCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const scale = dist > STICK_MAX_RADIUS ? STICK_MAX_RADIUS / dist : 1;
    const kx = dx * scale;
    const ky = dy * scale;
    setKnob({ x: kx, y: ky });
    const strafe = kx / STICK_MAX_RADIUS;
    const forward = -ky / STICK_MAX_RADIUS;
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
        className="fixed bottom-6 left-6 z-20 w-[116px] h-[116px] rounded-full bg-[#090c12]/72 border border-[#d49b4a]/45 pointer-events-auto touch-none flex items-center justify-center"
        style={{ marginBottom: 'env(safe-area-inset-bottom)', marginLeft: 'env(safe-area-inset-left)' }}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
      >
        <div className="w-[82px] h-[82px] rounded-full border border-[#ece4d4]/14 pointer-events-none" />
        <div
          className="absolute w-12 h-12 rounded-full bg-[#d49b4a]/80 border border-[#f5dfa8]/90 pointer-events-none"
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Bottom-Right: Tactile Horror Action Cluster */}
      <div
        className="fixed bottom-6 right-5 z-20 flex flex-col items-end gap-2.5 pointer-events-auto touch-none"
        style={{ marginBottom: 'env(safe-area-inset-bottom)', marginRight: 'env(safe-area-inset-right)' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Top row: Optional Interact [E], Flashlight & Sprint */}
        <div className="flex items-center gap-2.5">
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
              className={`w-[58px] h-[58px] rounded-full border flex flex-col items-center justify-center text-[10px] font-semibold transition-colors touch-none ${
                highlightInteract
                  ? 'bg-[#b37829]/95 border-[#ffe2a3] text-[#151008]'
                  : 'bg-[#090c12]/82 border-[#d49b4a]/45 text-[#e6cf9d]'
              }`}
            >
              <span className="text-base leading-none font-mono-num">E</span>
              <span className="mt-0.5 leading-none">{isKy ? 'Алуу' : 'Действ.'}</span>
            </button>
          )}
          <button
            type="button"
            data-testid="mobile-btn-flashlight"
            aria-label={isKy ? 'Фонарь' : 'Фонарик'}
            aria-pressed={flashlightOn}
            onPointerDown={(e) => {
              e.stopPropagation();
              onToggleFlashlight();
            }}
            className={`w-[54px] h-[54px] rounded-full border flex flex-col items-center justify-center text-[10px] font-medium transition-colors touch-none ${
              flashlightOn
                ? 'bg-[#2a2112]/90 border-[#d49b4a] text-[#f6d992]'
                : 'bg-[#090c12]/82 border-[#ece4d4]/25 text-[#c7bfb0]'
            }`}
          >
            <FlashlightIcon on={flashlightOn} className="w-5 h-5" />
            <span className="mt-0.5 leading-none">{isKy ? 'Жарык' : 'Свет'}</span>
          </button>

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
            className={`w-[54px] h-[54px] rounded-full border flex flex-col items-center justify-center text-[10px] font-medium transition-colors touch-none ${
              sprinting
                ? 'bg-[#361614]/92 border-[#e05b4c] text-[#ffd4cc]'
                : 'bg-[#090c12]/82 border-[#ece4d4]/25 text-[#d6cec0]'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span className="mt-0.5 leading-none">{isKy ? 'Чуркоо' : 'Бег'}</span>
          </button>
        </div>

        {/* Bottom row: Crouch & Large Hold-Breath button */}
        <div className="flex items-center gap-2.5">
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
            className={`w-[58px] h-[58px] rounded-full border flex flex-col items-center justify-center text-[10px] font-medium transition-colors touch-none ${
              crouching
                ? 'bg-[#2a2011]/92 border-[#d99b52] text-[#f5d89e]'
                : 'bg-[#090c12]/82 border-[#ece4d4]/28 text-[#dcd4c4]'
            } ${crouching && inLowNiche ? 'opacity-65' : ''}`}
          >
            <span className="text-[15px] leading-none font-bold">{crouching ? '▼' : '▬'}</span>
            <span className="mt-1 leading-none">{isKy ? 'Эңкей' : 'Присед'}</span>
          </button>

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
            className={`w-[68px] h-[68px] rounded-full border flex flex-col items-center justify-center text-[10px] font-semibold transition-colors touch-none ${
              holdingBreath
                ? 'bg-[#10263e]/95 border-[#7ba6de] text-[#cfe4ff]'
                : 'bg-[#090c12]/86 border-[#7ba6de]/55 text-[#c8dcf7]'
            }`}
          >
            <Wind className="w-5 h-5" />
            <span className="mt-0.5 leading-none">{isKy ? 'Дем' : 'Дыхание'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
