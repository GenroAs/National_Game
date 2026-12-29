import React from 'react';
import { EndRunSnapshot, GraphicsQuality, HudSnapshot, Language } from '../game/types';
import { ControlModePreference } from '../game/inputMode';
import { TEXT, t } from '../game/i18n';
import { formatTime } from '../game/rules';
import { BatteryIcon, CornerFiligree, FlashlightIcon, HairStrandIcon } from './KyrgyzIcons';

interface PauseModalProps {
  language: Language;
  quality: GraphicsQuality;
  exposure: number;
  controlMode: ControlModePreference;
  detectedTouch: boolean;
  muted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onToTitle: () => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeQuality: (quality: GraphicsQuality) => void;
  onChangeExposure: (exposure: number) => void;
  onChangeControlMode: (mode: ControlModePreference) => void;
  onToggleMute: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  language,
  quality,
  exposure,
  controlMode,
  detectedTouch,
  muted,
  onResume,
  onRestart,
  onToTitle,
  onChangeLanguage,
  onChangeQuality,
  onChangeExposure,
  onChangeControlMode,
  onToggleMute,
}) => (
  <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090c12]/72 p-3 sm:p-4">
    <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto p-5 sm:p-7 kyrgyz-panel rounded-sm">
      <CornerFiligree className="absolute top-2 left-2 w-6 h-6 pointer-events-none" />
      <CornerFiligree className="absolute top-2 right-2 w-6 h-6 -scale-x-100 pointer-events-none" />
      <CornerFiligree className="absolute bottom-2 left-2 w-6 h-6 -scale-y-100 pointer-events-none" />
      <CornerFiligree className="absolute bottom-2 right-2 w-6 h-6 -scale-100 pointer-events-none" />

      <h2 className="font-display text-3xl font-semibold text-[#f3ead8] text-center">
        {t(TEXT.pauseTitle, language)}
      </h2>

      <div className="mt-6 space-y-4">
        {/* Language */}
        <div className="flex items-center justify-between gap-4 text-sm">
          <span className="text-[#c8bfaf]">{t(TEXT.languageLabel, language)}</span>
          <div className="flex gap-1 p-1 bg-[#0e1218] rounded-sm border border-[#ece4d4]/15">
            {(['ru', 'ky'] as Language[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onChangeLanguage(code)}
                className={`px-3 py-1 text-xs font-semibold rounded-sm cursor-pointer ${
                  language === code ? 'bg-[#d49b4a] text-[#14100a]' : 'text-[#cfc7b7]'
                }`}
              >
                {code === 'ru' ? 'Русский' : 'Кыргызча'}
              </button>
            ))}
          </div>
        </div>

        {/* Graphics Quality */}
        <div className="flex items-center justify-between gap-4 text-sm">
          <span className="text-[#c8bfaf]">{t(TEXT.qualityLabel, language)}</span>
          <div className="flex gap-1 p-1 bg-[#0e1218] rounded-sm border border-[#ece4d4]/15">
            {(
              [
                ['low', TEXT.qualityLow],
                ['medium', TEXT.qualityMedium],
                ['high', TEXT.qualityHigh],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeQuality(id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-sm cursor-pointer ${
                  quality === id ? 'bg-[#d49b4a] text-[#14100a]' : 'text-[#cfc7b7]'
                }`}
              >
                {t(label, language)}
              </button>
            ))}
          </div>
        </div>

        {/* Brightness / Exposure */}
        <div className="space-y-1.5 text-sm">
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="setting-exposure" className="text-[#c8bfaf]">
              {language === 'ru' ? 'Яркость' : 'Жарыктык'}
            </label>
            <span className="font-mono-num text-xs text-[#d49b4a]">
              {exposure.toFixed(2)}
            </span>
          </div>
          <input
            id="setting-exposure"
            type="range"
            min={0.5}
            max={2.0}
            step={0.05}
            value={exposure}
            onChange={(e) => onChangeExposure(parseFloat(e.target.value))}
            className="w-full accent-[#d49b4a] cursor-pointer"
          />
        </div>

        {/* Controls mode (Auto-detect by default with manual override) */}
        <div className="flex items-center justify-between gap-4 text-sm">
          <span className="text-[#c8bfaf]">
            {language === 'ru' ? 'Управление' : 'Башкаруу'}
          </span>
          <div className="flex gap-1 p-1 bg-[#0e1218] rounded-sm border border-[#ece4d4]/15">
            {(
              [
                ['auto', language === 'ru' ? `Авто (${detectedTouch ? 'Тел' : 'ПК'})` : `Авто (${detectedTouch ? 'Тел' : 'ПК'})`],
                ['touch', language === 'ru' ? 'Телефон' : 'Телефон'],
                ['desktop', 'ПК'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeControlMode(id)}
                className={`px-2 py-1 text-xs font-medium rounded-sm cursor-pointer ${
                  controlMode === id ? 'bg-[#d49b4a] text-[#14100a]' : 'text-[#cfc7b7]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Audio toggle */}
        <div className="flex items-center justify-between gap-4 text-sm">
          <span className="text-[#c8bfaf]">
            {language === 'ru' ? 'Звук' : 'Үн'}
          </span>
          <button
            type="button"
            onClick={onToggleMute}
            className="kyrgyz-btn-ghost px-3.5 py-1.5 text-xs font-medium rounded-sm cursor-pointer"
          >
            {muted ? t(TEXT.soundOff, language) : t(TEXT.soundOn, language)}
          </button>
        </div>
      </div>

      <div className="mt-7 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onResume}
          className="kyrgyz-btn-primary w-full py-3 text-sm font-semibold rounded-sm cursor-pointer"
        >
          {t(TEXT.resume, language)}
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="kyrgyz-btn-ghost w-full py-2.5 text-sm font-medium rounded-sm cursor-pointer"
        >
          {t(TEXT.restart, language)}
        </button>
        <button
          type="button"
          onClick={onToTitle}
          className="kyrgyz-btn-ghost w-full py-2.5 text-sm font-medium rounded-sm cursor-pointer"
        >
          {t(TEXT.toTitle, language)}
        </button>
      </div>
    </div>
  </div>
);

interface InventoryModalProps {
  hud: HudSnapshot;
  language: Language;
  onUseBattery: () => void;
  onClose: () => void;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  hud,
  language,
  onUseBattery,
  onClose,
}) => (
  <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090c12]/76 p-4">
    <div className="relative w-full max-w-2xl p-6 md:p-8 kyrgyz-panel rounded-sm max-h-[90vh] overflow-y-auto">
      <CornerFiligree className="absolute top-2 left-2 w-7 h-7 pointer-events-none" />
      <CornerFiligree className="absolute top-2 right-2 w-7 h-7 -scale-x-100 pointer-events-none" />

      <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#d49b4a]/25">
        <h2 className="font-display text-3xl font-semibold text-[#f3ead8]">
          {t(TEXT.inventoryTitle, language)}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="kyrgyz-btn-ghost px-4 py-1.5 text-xs font-medium rounded-sm cursor-pointer"
        >
          {t(TEXT.inventoryClose, language)}
        </button>
      </div>

      {/* Items grid */}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Flashlight */}
        <div className="p-4 bg-[#10141b] border border-[#ece4d4]/14 rounded-sm flex items-start gap-3">
          <FlashlightIcon on={hud.flashlightOn} className="w-7 h-7 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-sm font-semibold text-[#f3ead8]">
              <span>{t(TEXT.inventoryFlashlight, language)}</span>
              <span className="font-mono-num text-[#d49b4a]">{hud.battery}%</span>
            </div>
            <p className="mt-1 text-xs text-[#b5ae9f] leading-relaxed">
              {t(TEXT.inventoryFlashlightDesc, language)}
            </p>
          </div>
        </div>

        {/* Spare Batteries */}
        <div className="p-4 bg-[#10141b] border border-[#ece4d4]/14 rounded-sm flex items-start gap-3">
          <BatteryIcon className="w-7 h-7 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-sm font-semibold text-[#f3ead8]">
              <span>{t(TEXT.inventoryBattery, language)}</span>
              <span className="font-mono-num text-[#d49b4a]">×{hud.spareBatteries}</span>
            </div>
            <p className="mt-1 text-xs text-[#b5ae9f] leading-relaxed">
              {t(TEXT.inventoryBatteryDesc, language)}
            </p>
            {hud.spareBatteries > 0 && hud.battery < 99 && (
              <button
                type="button"
                onClick={onUseBattery}
                className="mt-2.5 kyrgyz-btn-primary px-3 py-1.5 text-xs font-semibold rounded-sm cursor-pointer"
              >
                {t(TEXT.useBattery, language)}
              </button>
            )}
          </div>
        </div>

        {/* Albasty Hair Strand */}
        {hud.hairCollected && (
          <div className="p-4 bg-[#1a1610] border border-[#d49b4a]/45 rounded-sm flex items-start gap-3 md:col-span-2">
            <HairStrandIcon className="w-7 h-7 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-[#f5d896]">
                {t(TEXT.inventoryHair, language)}
              </div>
              <p className="mt-1 text-xs text-[#d6cbb7] leading-relaxed">
                {t(TEXT.inventoryHairDesc, language)}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Cultural Journal: Fact vs Legend clearly separated! */}
      <div className="mt-6 pt-5 border-t border-[#d49b4a]/25">
        <h3 className="font-display text-2xl font-semibold text-[#d49b4a]">
          {t(TEXT.journalSection, language)}
        </h3>

        {hud.tabletRead ? (
          <div className="mt-3 space-y-3 text-sm leading-relaxed">
            <div className="p-3.5 bg-[#10141b] border border-[#ece4d4]/14 rounded-sm">
              <div className="text-xs font-semibold text-[#a5c6dc]">
                {t(TEXT.journalFactBadge, language)} · {t(TEXT.stage1Title, language)}
              </div>
              <p className="mt-1.5 text-[#dcd4c4] text-[13px]">
                {t(TEXT.journalBuranaFact, language)}
              </p>
            </div>
            <div className="p-3.5 bg-[#161214] border border-[#d49b4a]/25 rounded-sm">
              <div className="text-xs font-semibold text-[#d49b4a]">
                {t(TEXT.journalLegendBadge, language)} · Албарсты
              </div>
              <p className="mt-1.5 text-[#dcd4c4] text-[13px]">
                {t(TEXT.journalAlbarstyLegend, language)}
              </p>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-xs text-[#b5ae9f]">{t(TEXT.journalUnread, language)}</p>
        )}
      </div>
    </div>
  </div>
);

interface EndRunModalProps {
  endRun: EndRunSnapshot;
  language: Language;
  onRestart: () => void;
  onToTitle: () => void;
}

export const EndRunModal: React.FC<EndRunModalProps> = ({
  endRun,
  language,
  onRestart,
  onToTitle,
}) => {
  const isWin = endRun.outcome === 'victory';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090c12]/78 p-4">
      <div className="relative w-full max-w-md p-7 kyrgyz-panel rounded-sm text-center">
        <CornerFiligree className="absolute top-2 left-2 w-6 h-6 pointer-events-none" />
        <CornerFiligree className="absolute top-2 right-2 w-6 h-6 -scale-x-100 pointer-events-none" />
        <CornerFiligree className="absolute bottom-2 left-2 w-6 h-6 -scale-y-100 pointer-events-none" />
        <CornerFiligree className="absolute bottom-2 right-2 w-6 h-6 -scale-100 pointer-events-none" />

        <h2
          className={`font-display text-4xl font-semibold ${
            isWin ? 'text-[#f4d48c]' : 'text-[#e09384]'
          }`}
        >
          {isWin ? t(TEXT.victoryTitle, language) : t(TEXT.gameoverTitle, language)}
        </h2>

        <p className="mt-3 text-sm text-[#d2c9b8] leading-relaxed">
          {isWin ? t(TEXT.victoryText, language) : t(TEXT.gameoverText, language)}
        </p>

        {/* Mastery / progress metrics */}
        <div className="mt-6 grid grid-cols-3 gap-2 py-4 border-y border-[#d49b4a]/22">
          <div>
            <div className="text-[11px] text-[#a9a294]">{t(TEXT.statTime, language)}</div>
            <div className="mt-1 font-mono-num text-lg font-medium text-[#f3ead8]">
              {formatTime(endRun.elapsedSec)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#a9a294]">
              {isWin ? t(TEXT.statBest, language) : t(TEXT.statAwareness, language)}
            </div>
            <div className="mt-1 font-mono-num text-lg font-medium text-[#d49b4a]">
              {isWin
                ? formatTime(endRun.bestTimeSec ?? endRun.elapsedSec)
                : `${endRun.maxSuspicion}%`}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#a9a294]">{t(TEXT.statHidden, language)}</div>
            <div className="mt-1 font-mono-num text-lg font-medium text-[#f3ead8]">
              {endRun.timesHidden}
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-center gap-3 text-xs text-[#b5ae9f]">
          <span>
            {t(TEXT.statBatteries, language)}:{' '}
            <strong className="text-[#ece4d4] font-mono-num">{endRun.batteriesCollected}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {t(TEXT.statTablet, language)}:{' '}
            <strong className="text-[#ece4d4]">
              {endRun.tabletRead ? t(TEXT.yes, language) : t(TEXT.no, language)}
            </strong>
          </span>
        </div>

        <div className="mt-7 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="kyrgyz-btn-primary w-full py-3 text-sm font-semibold rounded-sm cursor-pointer"
          >
            {isWin ? t(TEXT.playAgain, language) : t(TEXT.tryAgain, language)}
          </button>
          <button
            type="button"
            onClick={onToTitle}
            className="kyrgyz-btn-ghost w-full py-2.5 text-sm font-medium rounded-sm cursor-pointer"
          >
            {t(TEXT.toTitle, language)}
          </button>
        </div>
      </div>
    </div>
  );
};
