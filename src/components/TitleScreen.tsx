import React from 'react';
import { GraphicsQuality, Language } from '../game/types';
import { TundukCrest } from './KyrgyzIcons';
import { KyrgyzstanMapSelector } from './KyrgyzstanMapSelector';

export type PlayableStage = 'burana' | 'tashrabat' | 'sulaiman' | 'jailoo';

interface TitleScreenProps {
  stage: PlayableStage;
  language: Language;
  quality: GraphicsQuality;
  cleared: boolean;
  touchControlsActive: boolean;
  onSelectStage: (stage: PlayableStage) => void;
  onStart: () => void;
  onStartStage: (stage: PlayableStage) => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeQuality: (quality: GraphicsQuality) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  stage,
  language,
  quality,
  cleared,
  touchControlsActive,
  onSelectStage,
  onStart,
  onStartStage,
  onChangeLanguage,
  onChangeQuality,
}) => {
  const isKy = language === 'ky';
  const isTash = stage === 'tashrabat';
  const isSun = stage === 'sulaiman';
  const isJailoo = stage === 'jailoo';

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5 md:p-6 lg:p-9 [@media(max-height:500px)]:py-2.5 [@media(max-height:500px)]:px-4 pointer-events-none select-none overflow-y-auto"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left))',
        paddingRight: 'max(1rem, env(safe-area-inset-right))',
      }}
    >
      {/* Left gradient scrim keeping moonlit architecture readable behind the map */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(4,7,14,0.92) 0%, rgba(4,7,14,0.72) 48%, rgba(4,7,14,0.34) 84%, rgba(4,7,14,0.44) 100%)',
        }}
      />

      {/* Top row: Tunduk emblem + RU/KY language switch */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 pointer-events-auto">
          <TundukCrest className="w-8 h-8 sm:w-10 sm:h-10 [@media(max-height:500px)]:w-7 [@media(max-height:500px)]:h-7 shrink-0" />
          <div className="text-xs sm:text-sm text-[#e8dfcd] font-medium tracking-wide truncate hud-text-shadow">
            {isJailoo
              ? isKy
                ? '4-баскыч · Түнкү жайлоо (Отту жеткир)'
                : 'Этап 4 · Ночной джайлоо (Донеси огонь)'
              : isSun
                ? isKy
                  ? '3-баскыч · Сулайман-Тоо үңкүрлөрү (Күн нуру)'
                  : 'Этап 3 · Пещеры под Сулайман-Тоо (Солнечный луч)'
                : isTash
                  ? isKy
                    ? '2-баскыч · Таш-Рабат жана Жез тырмак'
                    : 'Этап 2 · Таш-Рабат и Жез тырмак'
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

      {/* Main Content: Stage Info on Left + Interactive Kyrgyzstan Map on Right */}
      <div className="relative z-10 my-auto py-3 [@media(max-height:500px)]:py-1.5 grid grid-cols-1 md:grid-cols-[minmax(0,285px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,390px)_minmax(0,1fr)] items-center gap-4 md:gap-5 lg:gap-8 max-w-7xl w-full">
        <div className="pointer-events-auto">
          <div className="text-[11px] sm:text-xs text-[#d49b4a] font-medium tracking-wide mb-1.5 [@media(max-height:500px)]:mb-0.5 hud-text-shadow">
            {isJailoo
              ? isKy
                ? 'Ысык-Көл облусу · бийик тоолуу жайлоо (2 900 м)'
                : 'Иссык-Кульская область · высокогорный джайлоо (2 900 м н. у. м.)'
              : isSun
                ? isKy
                  ? 'Ош облусу · Сулайман-Тоо астындагы үңкүрлөр (1 100 м)'
                  : 'Ошская область · глубокие пещеры под Сулайман-Тоо (1 100 м н. у. м.)'
                : isTash
                  ? isKy
                    ? 'Нарын облусу · деңиз деңгээлинен 3 530 м'
                    : 'Нарынская область · 3 530 м н. у. м.'
                  : isKy
                    ? 'Чүй облусу · Токмок (деңиз деңг. 900 м)'
                    : 'Чуйская область · близ Токмока (900 м н. у. м.)'}
          </div>

          <h1
            className="font-display text-4xl sm:text-5xl md:text-[44px] lg:text-6xl [@media(max-height:500px)]:text-3xl font-semibold text-[#f3ead8] leading-[1.03] tracking-tight hud-text-shadow"
            style={{ textWrap: 'balance' }}
          >
            {isJailoo
              ? isKy
                ? 'Отту жеткир'
                : 'Донеси огонь'
              : isSun
                ? isKy
                  ? 'Күн нуру'
                  : 'Солнечный луч'
                : isTash
                  ? 'Таш-Рабат'
                  : isKy
                    ? 'Бурана: Түнкү Тепкич'
                    : 'Башня Бурана'}
          </h1>

          <p className="mt-2 [@media(max-height:500px)]:mt-1 font-display italic text-lg sm:text-xl md:text-lg lg:text-2xl [@media(max-height:500px)]:text-base text-[#d49b4a] hud-text-shadow">
            {isJailoo
              ? isKy
                ? 'Түнкү туман · Колуңдагы акыркы чок'
                : 'Туманный луг · Последний уголь в чаше'
              : isSun
                ? isKy
                  ? 'Бирдиктүү үңкүр картасы · Асма кристалл'
                  : 'Единая карта пещер · Подвесной кристалл'
                : isTash
                  ? isKy
                    ? 'Кулакчын менен ойноо сунушталат'
                    : 'Четыре части тундука до рассвета'
                  : isKy
                    ? 'Кулакчын менен ойноо сунушталат'
                    : 'Лучше играть в наушниках'}
          </p>

          <p className="mt-2 [@media(max-height:500px)]:mt-1 text-xs sm:text-sm md:text-[12.5px] lg:text-[15px] [@media(max-height:500px)]:text-[11.5px] [@media(max-height:500px)]:leading-snug [@media(max-height:500px)]:line-clamp-4 text-[#d1c8b8] leading-relaxed max-w-md hud-text-shadow">
            {isJailoo
              ? isKy
                ? 'Чоң эненин боз үйүндө очок өчтү. Түтүн изи жана алыскы иттин үргөнү боюнча чокту өчүрбөй жеткириңиз. Чокту үйлөө үчүн ылдый карап [E] кармап туруңуз.'
                : 'В бабушкиной юрте погас очаг. Идите по дымку и лаю собаки через туманный ночной джайлоо, не дав углю остыть. Чтобы раздуть его, смотрите вниз на чашу и держите [E].'
              : isSun
                ? isKy
                  ? 'Байланышкан үңкүрлөрдөн 5 коло күзгү аркылуу күн нурун борбордук ороонун үстүндөгү кристаллга жеткириңиз — ал нурду түз ылдый жиберип, Дөөнү ташка айлантат.'
                  : 'Единый лабиринт пещер под Сулайман-Тоо: проведите луч от трещины в гроте через 5 бронзовых зеркал [E, мышь или A/D] к кристаллу под куполом центральной ямы. Оттуда свет ударит вниз и обратит Дөө в камень.'
                : isTash
                  ? isKy
                    ? 'Кербен сарайда түндүктүн 4 бөлүгүн таап, башкы эшикти ачыңыз. Жез тырмак шабыртты угат — келилердеги шкафтарга жашынып, очок жанында уктаганда курундагы бөлүктү алыңыз.'
                    : 'Соберите 4 части тундука в древнем караван-сарае: в случайной келье, на дне колодца, в тёмном зиндане и на поясе спящей у очага Жез тырмак. Прячьтесь в шкафах — она слышит шаги.'
                  : isKy
                    ? '18 кабаттуу тепкичтен ай жарыгы аркылуу түшүңүз. Албарсты үстү-астына жүрөт — үнүн уксаңыз, дубалдагы щелге жашынып, демди [Пробел] менен кармаңыз.'
                    : 'Спуститесь через 18 этажей под лунным светом из окон. Албарсты бродит вверх и вниз по лестнице — прячьтесь в щелях стены и задерживайте дыхание [Пробел].'}
          </p>

          <div className="mt-4 sm:mt-5 [@media(max-height:500px)]:mt-2.5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="kyrgyz-btn-primary px-6 sm:px-8 py-3 [@media(max-height:500px)]:py-2 text-sm font-semibold rounded-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isJailoo
                ? isKy
                  ? 'Жолго чыгуу'
                  : 'Выйти на джайлоо'
                : isSun
                  ? isKy
                    ? 'Үңкүргө кирүү'
                    : 'Войти в пещеру'
                  : isTash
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
          <div className="mt-4 [@media(max-height:500px)]:mt-2 flex items-center gap-2.5 sm:gap-3">
            <span className="text-xs text-[#b5ae9f] hud-text-shadow">
              {isKy ? 'Графика' : 'Графика'}
            </span>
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

        {/* Interactive Kyrgyzstan Republic Map */}
        <div className="w-full flex md:justify-end">
          <KyrgyzstanMapSelector
            stage={stage}
            language={language}
            clearedBurana={cleared}
            onSelectStage={onSelectStage}
            onStartStage={onStartStage}
          />
        </div>
      </div>

      {/* Bottom flat control hints */}
      <div className="relative z-10 text-[11px] sm:text-xs text-[#bfb7a8] hud-text-shadow leading-relaxed [@media(max-height:430px)]:hidden">
        {touchControlsActive
          ? isKy
            ? 'Сол джойстик — басуу · Экранды сүрүү — кароо · Оң баскычтар — аракет, отуруу, чуркоо'
            : 'Левый джойстик — ходьба · Свайп по экрану — обзор · Кнопки справа — действия'
          : isJailoo
            ? isKy
              ? 'WASD басуу · Чычкан кароо · Shift чуркоо (чок тез өчөт) · C акырын · Ылдый + E чокту үйлөө · Esc тыным'
              : 'WASD движение · Мышь обзор · Shift бег (уголь тускнеет быстрее) · C тихо · Вниз + E раздуть уголь · Esc пауза'
            : isSun
              ? isKy
                ? 'WASD кыймыл · Чычкан кароо · Shift чуркоо · C эңкейүү · E күзгү · F шам · Esc тыным'
                : 'WASD движение · Мышь обзор · Shift бег · C присед · E зеркало · G камень · F свеча · Esc пауза'
              : isTash
                ? isKy
                  ? 'WASD кыймыл · Чычкан кароо · Shift чуркоо · C / Ctrl эңкейүү · E аракет · F фонарь · Esc тыным'
                  : 'WASD движение · Мышь обзор · Shift бег · C / Ctrl присед · E действие · F фонарик · Esc пауза'
                : isKy
                  ? 'WASD кыймыл · Чычкан кароо · Shift чуркоо · Ctrl отуруу · F фонарь · Пробел дем кармоо · Esc тыным'
                  : 'WASD движение · Мышь обзор · Shift бег · Ctrl присед · F фонарик · Пробел дыхание · Esc пауза'}
      </div>
    </div>
  );
};
