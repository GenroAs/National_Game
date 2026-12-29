import React from 'react';
import { GraphicsQuality, Language } from '../game/types';
import { TundukCrest } from './KyrgyzIcons';

export type PlayableStage = 'burana' | 'tashrabat';

interface TitleScreenProps {
  stage: PlayableStage;
  language: Language;
  quality: GraphicsQuality;
  cleared: boolean;
  onSelectStage: (stage: PlayableStage) => void;
  onStart: () => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeQuality: (quality: GraphicsQuality) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  stage,
  language,
  quality,
  cleared,
  onSelectStage,
  onStart,
  onChangeLanguage,
  onChangeQuality,
}) => {
  const isKy = language === 'ky';
  const isTash = stage === 'tashrabat';

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none select-none">
      {/* Left gradient scrim keeping moonlit architecture readable on the right */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(4,7,14,0.92) 0%, rgba(4,7,14,0.6) 44%, rgba(4,7,14,0.12) 82%, rgba(4,7,14,0.34) 100%)',
        }}
      />

      {/* Top row: Tunduk emblem + RU/KY language switch */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 pointer-events-auto">
          <TundukCrest className="w-10 h-10 shrink-0" />
          <div className="text-sm text-[#e8dfcd] font-medium tracking-wide hud-text-shadow">
            {isTash
              ? isKy
                ? '2-баскыч · 1-бөлүк: карта жана жарык'
                : 'Этап 2 · Часть 1: карта и свет'
              : isKy
                ? '1-баскыч · 18 кабаттуу мунара'
                : 'Этап 1 · 18 этажей башни Бурана'}
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-sm bg-[#0c1016]/88 border border-[#d49b4a]/35 pointer-events-auto">
          {(['ru', 'ky'] as Language[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => onChangeLanguage(code)}
              aria-pressed={language === code}
              className={`px-3 py-1.5 text-xs font-semibold rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                language === code
                  ? 'bg-[#d49b4a] text-[#14100a]'
                  : 'text-[#d8d0c0] hover:text-white'
              }`}
            >
              {code === 'ru' ? 'РУС' : 'КЫР'}
            </button>
          ))}
        </div>
      </div>

      {/* Main Title & Start CTA */}
      <div className="relative z-10 my-auto max-w-lg pointer-events-auto">
        {/* Stage Switcher */}
        <div className="mb-4 inline-flex items-center gap-1 p-1 rounded-sm bg-[#0c1016]/88 border border-[#ece4d4]/18">
          <button
            type="button"
            data-stage="burana"
            onClick={() => onSelectStage('burana')}
            aria-pressed={!isTash}
            className={`px-3 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              !isTash
                ? 'bg-[#d49b4a] text-[#14100a]'
                : 'text-[#cfc7b7] hover:text-white'
            }`}
          >
            {isKy ? '1. Бурана' : '1. Башня Бурана'}
          </button>
          <button
            type="button"
            data-stage="tashrabat"
            onClick={() => onSelectStage('tashrabat')}
            aria-pressed={isTash}
            className={`px-3 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              isTash
                ? 'bg-[#d49b4a] text-[#14100a]'
                : 'text-[#cfc7b7] hover:text-white'
            }`}
          >
            {isKy ? '2. Таш-Рабат' : '2. Таш-Рабат'}
          </button>
        </div>

        <h1
          className="font-display text-5xl md:text-6xl font-semibold text-[#f3ead8] leading-[1.03] tracking-tight hud-text-shadow"
          style={{ textWrap: 'balance' }}
        >
          {isTash
            ? 'Таш-Рабат'
            : isKy
              ? 'Бурана: Түнкү Тепкич'
              : 'Башня Бурана'}
        </h1>

        <p className="mt-3 font-display italic text-xl md:text-2xl text-[#d49b4a] hud-text-shadow">
          {isTash
            ? isKy
              ? 'План боюнча байыркы кербен сарай'
              : 'Древний караван-сарай по плану'
            : isKy
              ? 'Кулакчын менен ойноо сунушталат'
              : 'Лучше играть в наушниках'}
        </p>

        <p className="mt-3 text-sm md:text-[15px] text-[#d1c8b8] leading-relaxed max-w-md hud-text-shadow">
          {isTash
            ? isKy
              ? 'Байыркы таш кербен сарайын кыдырып чыгыңыз: 25 бөлмө, 15-күмбөздүү зал жана очок, 1–12 келилер, 17/24 галереялар, 25-кудук жана 20-зиндан. Бул бөлүктө — карта, басуу жана жарык.'
              : 'Исследуйте караван-сарай строго по плану: 25 помещений, купольный зал 15 с очагом, кельи 1–12, галереи 17 и 24, колодец 25 и яма-зиндан 20. Сейчас: только карта, ходьба и свет.'
            : isKy
              ? '18 кабаттуу тепкичтен ай жарыгы аркылуу түшүңүз. Албарсты үстү-астына жүрөт — үнүн уксаңыз, дубалдагы щелге жашынып, демди [Пробел] менен кармаңыз.'
              : 'Спуститесь через 18 этажей под лунным светом из окон. Албарсты бродит вверх и вниз по лестнице — прячьтесь в щелях стены и задерживайте дыхание [Пробел].'}
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="kyrgyz-btn-primary px-8 py-3.5 text-sm font-semibold rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isTash
              ? isKy
                ? 'Таш-Рабатка кирүү'
                : 'Войти в Таш-Рабат'
              : cleared
                ? isKy
                  ? 'Кайра түшүү'
                  : 'Спуститься снова'
                : isKy
                  ? 'Түшүүнү баштоо'
                  : 'Начать спуск'}
          </button>
        </div>

        {/* Graphics Quality */}
        <div className="mt-6 flex items-center gap-3">
          <span className="text-xs text-[#b5ae9f] hud-text-shadow">Графика</span>
          <div className="flex items-center gap-1 p-1 rounded-sm bg-[#0c1016]/85 border border-[#ece4d4]/15">
            {(
              [
                ['low', isKy ? 'Төмөн' : 'Низкая'],
                ['medium', isKy ? 'Орто' : 'Средняя'],
                ['high', isKy ? 'Жогорку' : 'Высокая'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeQuality(id)}
                aria-pressed={quality === id}
                className={`px-2.5 py-1 text-xs font-medium rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  quality === id
                    ? 'bg-[#d49b4a]/90 text-[#14100a]'
                    : 'text-[#cfc7b7] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom flat control hints */}
      <div className="relative z-10 text-xs text-[#bfb7a8] hud-text-shadow leading-relaxed">
        {isTash
          ? isKy
            ? 'WASD кыймыл · Чычкан кароо · Shift чуркоо · C / Ctrl эңкейүү · F фонарь · Esc тыным'
            : 'WASD движение · Мышь обзор · Shift бег · C / Ctrl присед · F фонарик · Esc пауза'
          : isKy
            ? 'WASD кыймыл · Чычкан кароо · Shift чуркоо · Ctrl отуруу · F фонарь · Пробел дем кармоо · Esc тыным'
            : 'WASD движение · Мышь обзор · Shift бег · Ctrl присед · F фонарик · Пробел дыхание · Esc пауза'}
      </div>
    </div>
  );
};
