import React, { useMemo, useState } from 'react';
import { Language } from '../game/types';
import type { PlayableStage } from './TitleScreen';
import {
  A365_REAL_ROUTE,
  A365_STOPS,
  CHATYR_KOL_POLY,
  INTERNAL_OBLAST_BORDERS,
  ISSYK_KUL_POLY,
  KYRGYZSTAN_OBLASTS,
  KYRGYZSTAN_OUTER_BORDER,
  LAT_MAX,
  LAT_MIN,
  LON_MAX,
  LON_MIN,
  MAJOR_RIVERS,
  MAP_H,
  MAP_W,
  MOUNTAIN_RIDGES,
  OblastId,
  REFERENCE_CITIES,
  SCALE_BAR_200KM_PX,
  SONG_KUL_POLY,
  TOKTOGUL_POLY,
  projectKg,
  toSvgPath,
} from './kyrgyzstanMapData';

interface KyrgyzstanMapSelectorProps {
  stage: PlayableStage;
  language: Language;
  clearedBurana: boolean;
  onSelectStage: (stage: PlayableStage) => void;
  onStartStage: (stage: PlayableStage) => void;
}

interface StageMapNode {
  id: PlayableStage;
  oblastId: OblastId;
  num: string;
  lon: number;
  lat: number;
  titleRu: string;
  titleKy: string;
  regionRu: string;
  regionKy: string;
  elevRu: string;
  elevKy: string;
  elevShortRu: string;
  elevShortKy: string;
  coords: string;
  calloutPos: 'above' | 'right' | 'below';
}

const STAGE_NODES: ReadonlyArray<StageMapNode> = [
  {
    id: 'burana',
    oblastId: 'chuy',
    num: 'I',
    lon: 75.25,
    lat: 42.746,
    titleRu: 'Башня Бурана',
    titleKy: 'Бурана мунарасы',
    regionRu: 'Чуйская область',
    regionKy: 'Чүй облусу',
    elevRu: '900 м над уровнем моря',
    elevKy: 'деңиз деңгээлинен 900 м',
    elevShortRu: '900 м н. у. м.',
    elevShortKy: 'бийикт. 900 м',
    coords: '42.75° N · 75.25° E',
    calloutPos: 'above',
  },
  {
    id: 'tashrabat',
    oblastId: 'naryn',
    num: 'II',
    lon: 75.29,
    lat: 40.822,
    titleRu: 'Таш-Рабат',
    titleKy: 'Таш-Рабат',
    regionRu: 'Нарынская область',
    regionKy: 'Нарын облусу',
    elevRu: '3 530 м над уровнем моря',
    elevKy: 'деңиз деңгээлинен 3 530 м',
    elevShortRu: '3 530 м н. у. м.',
    elevShortKy: 'бийикт. 3 530 м',
    coords: '40.82° N · 75.29° E',
    calloutPos: 'right',
  },
  {
    id: 'sulaiman',
    oblastId: 'osh',
    num: 'III',
    lon: 72.78,
    lat: 40.53,
    titleRu: 'Солнечный луч',
    titleKy: 'Күн нуру',
    regionRu: 'Ошская область',
    regionKy: 'Ош облусу',
    elevRu: '1 100 м над уровнем моря (Сулайман-Тоо)',
    elevKy: 'деңиз деңгээлинен 1 100 м (Сулайман-Тоо)',
    elevShortRu: 'Ош · 1 100 м н. у. м.',
    elevShortKy: 'Ош · бийикт. 1 100 м',
    coords: '40.53° N · 72.78° E',
    calloutPos: 'below',
  },
  {
    id: 'jailoo',
    oblastId: 'issyk_kul',
    num: 'IV',
    lon: 77.65,
    lat: 41.92,
    titleRu: 'Донеси огонь',
    titleKy: 'Отту жеткир',
    regionRu: 'Иссык-Кульская область',
    regionKy: 'Ысык-Көл облусу',
    elevRu: '2 900 м над уровнем моря (Джайлоо)',
    elevKy: 'деңиз деңгээлинен 2 900 м (Жайлоо)',
    elevShortRu: 'Джайлоо · 2 900 м',
    elevShortKy: 'Жайлоо · 2 900 м',
    coords: '41.92° N · 77.65° E',
    calloutPos: 'below',
  },
];

export const KyrgyzstanMapSelector: React.FC<KyrgyzstanMapSelectorProps> = ({
  stage,
  language,
  clearedBurana,
  onSelectStage,
  onStartStage,
}) => {
  const isKy = language === 'ky';
  const [hovered, setHovered] = useState<PlayableStage | null>(null);

  const shapes = useMemo(
    () => ({
      outer: toSvgPath(KYRGYZSTAN_OUTER_BORDER),
      oblasts: KYRGYZSTAN_OBLASTS.map((o) => ({
        ...o,
        d: toSvgPath(o.polygon),
        labelPos: projectKg(o.labelLon, o.labelLat),
      })),
      internalBorders: INTERNAL_OBLAST_BORDERS.map((b) => toSvgPath(b, false)),
      issykKul: toSvgPath(ISSYK_KUL_POLY),
      songKul: toSvgPath(SONG_KUL_POLY),
      chatyrKol: toSvgPath(CHATYR_KOL_POLY),
      toktogul: toSvgPath(TOKTOGUL_POLY),
      rivers: MAJOR_RIVERS.map((r) => toSvgPath(r, false)),
      ridges: MOUNTAIN_RIDGES.map((r) => toSvgPath(r, false)),
      route: toSvgPath(A365_REAL_ROUTE, false),
    }),
    []
  );

  const activeNode = STAGE_NODES.find((n) => n.id === (hovered ?? stage)) ?? STAGE_NODES[1];
  const distLabelPos = projectKg(76.42, 41.78);
  const issykLabelPos = projectKg(77.26, 42.45);
  const songLabelPos = projectKg(74.88, 41.83);

  return (
    <div className="kyrgyz-panel relative w-full max-w-[740px] rounded-sm p-3 sm:p-4 md:p-4 lg:p-5 [@media(max-height:500px)]:p-2.5 pointer-events-auto">
      {/* Clean unboxed atlas header */}
      <div className="flex flex-wrap items-baseline justify-between gap-1.5 mb-2 [@media(max-height:500px)]:mb-1.5">
        <div>
          <div className="font-display text-base sm:text-lg lg:text-xl [@media(max-height:500px)]:text-base font-semibold text-[#f3ead8] leading-tight">
            {isKy ? 'Кыргыз Республикасынын картасы' : 'Карта Кыргызской Республики'}
          </div>
          <div className="text-[10px] sm:text-[11px] [@media(max-height:460px)]:hidden text-[#b8af9e] mt-0.5">
            {isKy
              ? '7 облус · жол A365 (~435 км) · белгини басып тандаңыз, кайра басып кириңиз'
              : '7 областей · трасса A365 (~435 км) · клик выбирает, повторный — вход'}
          </div>
        </div>
        <div className="hidden sm:block text-right text-[10px] font-mono-num text-[#d49b4a] shrink-0">
          {activeNode.coords}
        </div>
      </div>

      {/* Interactive Cartographic Canvas */}
      <div className="relative w-full aspect-[2/1] bg-[#0a0f17] border border-[#d49b4a]/26 rounded-[2px] overflow-hidden">
        <svg
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          className="block w-full h-full"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="kgMapVignette" cx="50%" cy="50%" r="72%">
              <stop offset="58%" stopColor="rgba(6,10,18,0)" />
              <stop offset="100%" stopColor="rgba(4,7,14,0.72)" />
            </radialGradient>
            <linearGradient id="kgLakeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#3c678f" />
              <stop offset="100%" stopColor="#1d354e" />
            </linearGradient>
            <filter id="kgRouteGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Latitude / Longitude Graticule */}
          {[40, 41, 42, 43].map((lat) => {
            const p1 = projectKg(LON_MIN, lat);
            const p2 = projectKg(LON_MAX, lat);
            return (
              <g key={`lat-${lat}`}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="rgba(212,155,74,0.075)"
                  strokeWidth="0.7"
                />
                <text
                  x={6}
                  y={p1.y + 3}
                  fill="rgba(200,192,176,0.3)"
                  fontSize="7"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {lat}°N
                </text>
              </g>
            );
          })}
          {[70, 72, 74, 76, 78, 80].map((lon) => {
            const p1 = projectKg(lon, LAT_MAX);
            const p2 = projectKg(lon, LAT_MIN);
            return (
              <g key={`lon-${lon}`}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="rgba(212,155,74,0.075)"
                  strokeWidth="0.7"
                />
                <text
                  x={p1.x}
                  y={MAP_H - 6}
                  textAnchor="middle"
                  fill="rgba(200,192,176,0.3)"
                  fontSize="7"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {lon}°E
                </text>
              </g>
            );
          })}

          {/* Subtle elevation shadow under the Republic */}
          <path d={shapes.outer} transform="translate(2, 4)" fill="rgba(0,0,0,0.58)" />

          {/* 7 Oblast Filled Polygons (active stage's oblast gets warm brass-obsidian tint) */}
          {shapes.oblasts.map((oblast) => {
            const isActiveOblast = activeNode.oblastId === oblast.id;
            return (
              <path
                key={oblast.id}
                d={oblast.d}
                fill={isActiveOblast ? oblast.activeFill : oblast.baseFill}
                stroke="none"
                style={{ transition: 'fill 220ms ease' }}
              />
            );
          })}

          {/* Mountain ridge contours */}
          {shapes.ridges.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              stroke="rgba(236,228,212,0.09)"
              strokeWidth="1.25"
              strokeDasharray="6 4"
              strokeLinecap="round"
            />
          ))}

          {/* Rivers (Naryn & Chuy) */}
          {shapes.rivers.map((d, i) => (
            <path
              key={`river-${i}`}
              d={d}
              fill="none"
              stroke="rgba(92,148,196,0.34)"
              strokeWidth="1.15"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {/* Internal oblast borders (shared vertex-for-vertex, zero gaps) */}
          {shapes.internalBorders.map((d, i) => (
            <path
              key={`ib-${i}`}
              d={d}
              fill="none"
              stroke="rgba(222,192,138,0.34)"
              strokeWidth="0.9"
              strokeDasharray="3.5 2.5"
              strokeLinejoin="round"
            />
          ))}

          {/* Outer national border */}
          <path
            d={shapes.outer}
            fill="none"
            stroke="rgba(212,155,74,0.82)"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />

          {/* Lakes & reservoirs */}
          <path
            d={shapes.issykKul}
            fill="url(#kgLakeGrad)"
            stroke="rgba(160,206,242,0.56)"
            strokeWidth="0.9"
          />
          <path
            d={shapes.songKul}
            fill="url(#kgLakeGrad)"
            stroke="rgba(160,206,242,0.46)"
            strokeWidth="0.7"
          />
          <path
            d={shapes.chatyrKol}
            fill="url(#kgLakeGrad)"
            stroke="rgba(160,206,242,0.46)"
            strokeWidth="0.7"
          />
          <path
            d={shapes.toktogul}
            fill="url(#kgLakeGrad)"
            stroke="rgba(160,206,242,0.42)"
            strokeWidth="0.7"
          />

          {/* Water body names */}
          <text
            x={issykLabelPos.x}
            y={issykLabelPos.y + 3}
            textAnchor="middle"
            fill="rgba(222,238,252,0.78)"
            fontSize="8.5"
            fontStyle="italic"
            fontFamily="Cormorant Garamond, Georgia, serif"
          >
            {isKy ? 'Ысык-Көл' : 'Иссык-Куль'}
          </text>
          <text
            x={songLabelPos.x}
            y={songLabelPos.y + 2}
            textAnchor="end"
            fill="rgba(190,218,242,0.56)"
            fontSize="6.5"
            fontStyle="italic"
            fontFamily="Cormorant Garamond, Georgia, serif"
          >
            {isKy ? 'Соң-Көл' : 'Сон-Кёль'}
          </text>

          {/* Subtle Oblast names */}
          {shapes.oblasts.map((oblast) => {
            const isActiveOblast = activeNode.oblastId === oblast.id;
            return (
              <text
                key={`lbl-${oblast.id}`}
                x={oblast.labelPos.x}
                y={oblast.labelPos.y}
                textAnchor="middle"
                fill={
                  isActiveOblast
                    ? 'rgba(244,210,148,0.68)'
                    : 'rgba(218,210,196,0.34)'
                }
                fontSize={oblast.id === 'naryn' || oblast.id === 'issyk_kul' ? '8' : '6.8'}
                fontWeight="600"
                letterSpacing="0.06em"
                fontFamily="Manrope, sans-serif"
                style={{
                  paintOrder: 'stroke',
                  stroke: 'rgba(10,15,23,0.8)',
                  strokeWidth: 2.2,
                  textTransform: 'uppercase',
                }}
              >
                {isKy ? oblast.nameKy : oblast.nameRu}
              </text>
            );
          })}

          {/* Real A365 Highway Route (Burana -> Tokmok -> Boom -> Balykchy -> Kochkor -> Dolon -> Naryn -> At-Bashy -> Tash-Rabat) */}
          <path
            d={shapes.route}
            fill="none"
            stroke="rgba(12,8,4,0.85)"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={shapes.route}
            fill="none"
            stroke="#f0bc62"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#kgRouteGlow)"
          />

          {/* A365 highway intermediate stops */}
          {A365_STOPS.map((st) => {
            const p = projectKg(st.lon, st.lat);
            return (
              <g key={st.labelRu}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="1.9"
                  fill="#0b1019"
                  stroke="#f0bc62"
                  strokeWidth="1.1"
                />
                <text
                  x={p.x + st.dx}
                  y={p.y + st.dy}
                  textAnchor={st.anchor}
                  fill="rgba(243,230,202,0.72)"
                  fontSize="6.7"
                  fontFamily="Manrope, sans-serif"
                  style={{
                    paintOrder: 'stroke',
                    stroke: 'rgba(10,15,23,0.9)',
                    strokeWidth: 2.2,
                  }}
                >
                  {isKy ? st.labelKy : st.labelRu}
                </text>
              </g>
            );
          })}

          {/* Distance & highway callout placed cleanly beside the A365 road */}
          <text
            x={distLabelPos.x}
            y={distLabelPos.y}
            textAnchor="start"
            fill="#f7d38d"
            fontSize="7.6"
            fontWeight="600"
            fontFamily="IBM Plex Mono, monospace"
            style={{
              paintOrder: 'stroke',
              stroke: 'rgba(10,15,23,0.95)',
              strokeWidth: 3.0,
            }}
          >
            {isKy ? 'A365 · ~435 км' : 'A365 · ~435 км'}
          </text>

          {/* Other regional capital reference dots */}
          {REFERENCE_CITIES.filter((c) => c.labelRu !== 'Ош').map((city) => {
            const p = projectKg(city.lon, city.lat);
            return (
              <g key={city.labelRu}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={city.capital ? 2.6 : 1.7}
                  fill={city.capital ? '#f3ead8' : 'rgba(218,210,196,0.58)'}
                />
                <text
                  x={p.x + city.dx}
                  y={p.y + city.dy}
                  textAnchor={city.anchor}
                  fill={city.capital ? 'rgba(243,234,216,0.88)' : 'rgba(214,206,192,0.58)'}
                  fontSize={city.capital ? '8.2' : '7'}
                  fontWeight={city.capital ? 600 : 400}
                  fontFamily="Manrope, sans-serif"
                  style={{
                    paintOrder: 'stroke',
                    stroke: 'rgba(10,15,23,0.88)',
                    strokeWidth: 2.2,
                  }}
                >
                  {isKy ? city.labelKy : city.labelRu}
                </text>
              </g>
            );
          })}

          {/* Compass rose (bottom-left) */}
          <g transform="translate(46, 266)" opacity="0.62">
            <circle cx="0" cy="0" r="13" fill="none" stroke="rgba(212,155,74,0.45)" strokeWidth="0.9" />
            <path d="M0 -17 L2.8 -2 L0 2 L-2.8 -2 Z" fill="#d49b4a" />
            <path d="M0 16 L2.2 2 L0 -2 L-2.2 2 Z" fill="rgba(236,228,212,0.35)" />
            <text
              x="0"
              y="-20"
              textAnchor="middle"
              fill="#e9dcc1"
              fontSize="7.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              {isKy ? 'Т' : 'С'}
            </text>
          </g>

          {/* True geographic scale bar (0 — 100 — 200 км) */}
          <g transform="translate(76, 304)" opacity="0.72">
            <line x1="0" y1="0" x2={SCALE_BAR_200KM_PX} y2="0" stroke="#e2c997" strokeWidth="1.2" />
            <line x1="0" y1="-3" x2="0" y2="3" stroke="#e2c997" strokeWidth="1.1" />
            <line
              x1={SCALE_BAR_200KM_PX / 2}
              y1="-2.5"
              x2={SCALE_BAR_200KM_PX / 2}
              y2="2.5"
              stroke="#e2c997"
              strokeWidth="1"
            />
            <line
              x1={SCALE_BAR_200KM_PX}
              y1="-3"
              x2={SCALE_BAR_200KM_PX}
              y2="3"
              stroke="#e2c997"
              strokeWidth="1.1"
            />
            <text x="0" y="-6" fill="#d8ccb4" fontSize="6.5" fontFamily="IBM Plex Mono, monospace">
              0
            </text>
            <text
              x={SCALE_BAR_200KM_PX / 2}
              y="-6"
              textAnchor="middle"
              fill="#d8ccb4"
              fontSize="6.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              100
            </text>
            <text
              x={SCALE_BAR_200KM_PX}
              y="-6"
              textAnchor="middle"
              fill="#d8ccb4"
              fontSize="6.5"
              fontFamily="IBM Plex Mono, monospace"
            >
              200 км
            </text>
          </g>

          {/* Subtle map vignette */}
          <rect x="0" y="0" width={MAP_W} height={MAP_H} fill="url(#kgMapVignette)" />
        </svg>

        {/* Interactive HTML landmark buttons placed on exact lat/lon coordinates */}
        {STAGE_NODES.map((node) => {
          const p = projectKg(node.lon, node.lat);
          const leftPct = (p.x / MAP_W) * 100;
          const topPct = (p.y / MAP_H) * 100;
          const isSelected = stage === node.id;
          const isHovered = hovered === node.id;
          const showCleared = node.id === 'burana' && clearedBurana;

          return (
            <button
              key={node.id}
              type="button"
              data-stage={node.id}
              aria-pressed={isSelected}
              aria-label={`${isKy ? node.titleKy : node.titleRu} — ${isKy ? node.regionKy : node.regionRu}, ${isKy ? node.elevKy : node.elevRu}`}
              onMouseEnter={() => setHovered(node.id)}
              onMouseLeave={() => setHovered((cur) => (cur === node.id ? null : cur))}
              onFocus={() => setHovered(node.id)}
              onBlur={() => setHovered((cur) => (cur === node.id ? null : cur))}
              onClick={() => {
                if (isSelected) {
                  onStartStage(node.id);
                } else {
                  onSelectStage(node.id);
                }
              }}
              onDoubleClick={() => onStartStage(node.id)}
              style={{ left: `${leftPct}%`, top: `${topPct}%` }}
              className="group absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer focus-visible:outline-none z-10 min-w-[44px] min-h-[44px]"
            >
              {/* Beacon pin centered strictly on the true geographic coordinate */}
              <span className="relative flex items-center justify-center">
                <span
                  className={`absolute rounded-full transition-all duration-200 ${
                    isSelected
                      ? 'w-9 h-9 bg-[#d49b4a]/24 border border-[#f2c673]/90'
                      : isHovered
                        ? 'w-8 h-8 bg-[#d49b4a]/16 border border-[#d49b4a]/70'
                        : 'w-6 h-6 bg-[#d49b4a]/10 border border-[#d49b4a]/40'
                  }`}
                />
                <span
                  className={`relative w-5 h-5 rounded-full flex items-center justify-center text-[9.5px] font-mono-num font-bold transition-transform duration-150 ${
                    isSelected
                      ? 'bg-[#d49b4a] text-[#14100a] ring-2 ring-[#fff1d0]/85 scale-110'
                      : 'bg-[#1a1f28] text-[#f3ead8] border border-[#d49b4a]/85 group-hover:scale-110'
                  } group-focus-visible:ring-2 group-focus-visible:ring-[#ffe2a0] group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-[#0a0f17]`}
                >
                  {node.num}
                </span>
              </span>

              {/* Clean callout shown on sm+ maps (hidden on narrow portrait where pins stay unobstructed + stage cards appear below) */}
              <span
                className={`hidden sm:block absolute whitespace-nowrap px-1.5 py-0.5 lg:px-2.5 lg:py-1 rounded-[2px] border text-left transition-all duration-150 pointer-events-none ${
                  node.calloutPos === 'above'
                    ? 'bottom-[calc(50%+11px)] lg:bottom-[calc(50%+15px)] left-1/2 -translate-x-1/2'
                    : node.calloutPos === 'below'
                      ? 'top-[calc(50%+11px)] lg:top-[calc(50%+16px)] left-1/2 -translate-x-1/2'
                      : 'left-[calc(50%+13px)] lg:left-[calc(50%+18px)] top-1/2 -translate-y-1/2'
                } ${
                  isSelected
                    ? 'bg-[#1b140b]/96 border-[#e8b058]/90 text-[#fff0cf] shadow-[0_4px_16px_rgba(0,0,0,0.72)]'
                    : 'bg-[#0e131c]/92 border-[#ece4d4]/24 text-[#ded5c5] group-hover:border-[#d49b4a]/72 group-hover:text-white'
                }`}
              >
                <span className="block font-display text-[11px] lg:text-[13.5px] font-semibold leading-none">
                  {isKy ? node.titleKy : node.titleRu}
                </span>
                <span className="hidden lg:block text-[9.5px] text-[#c8beab] mt-0.5 leading-none">
                  {isKy ? node.elevShortKy : node.elevShortRu}
                  {showCleared ? (isKy ? ' · Өтүлдү' : ' · Пройдено') : ''}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Narrow portrait mobile stage switcher grid (prevents tiny overlapping map labels) */}
      <div className="grid grid-cols-2 gap-1.5 mt-2.5 sm:hidden">
        {STAGE_NODES.map((node) => {
          const isSelected = stage === node.id;
          return (
            <button
              key={`mob-${node.id}`}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                if (isSelected) {
                  onStartStage(node.id);
                } else {
                  onSelectStage(node.id);
                }
              }}
              className={`flex items-center gap-2 px-2.5 py-2 rounded-sm border text-left cursor-pointer transition-colors ${
                isSelected
                  ? 'bg-[#2a1f0f]/95 border-[#e8b058] text-[#fff0cf]'
                  : 'bg-[#0e131c]/90 border-[#ece4d4]/18 text-[#d4cbb9]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[9.5px] font-mono-num font-bold shrink-0 ${
                  isSelected
                    ? 'bg-[#d49b4a] text-[#14100a]'
                    : 'bg-[#1a1f28] text-[#f3ead8] border border-[#d49b4a]/70'
                }`}
              >
                {node.num}
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block font-display text-[13px] font-semibold truncate">
                  {isKy ? node.titleKy : node.titleRu}
                </span>
                <span className="block text-[9.5px] text-[#b9ae9a] truncate">
                  {isKy ? node.elevShortKy : node.elevShortRu}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected route summary footer (clean unboxed metadata) */}
      <div className="mt-2 [@media(max-height:500px)]:mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10.5px] sm:text-[11px] text-[#c7beae]">
        <div className="flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-0.5">
          <span className="font-semibold text-[#f3ead8]">
            {isKy ? activeNode.titleKy : activeNode.titleRu}
          </span>
          <span aria-hidden="true">·</span>
          <span>{isKy ? activeNode.regionKy : activeNode.regionRu}</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#d49b4a]">
            {isKy ? activeNode.elevKy : activeNode.elevRu}
          </span>
          {activeNode.id !== 'sulaiman' && activeNode.id !== 'jailoo' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-[#b8c4d4]">
                {isKy ? 'Жол A365: ~435 км (6,5–7,5 саат)' : 'Путь по A365: ~435 км (6,5–7,5 ч)'}
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => onStartStage(stage)}
          className="text-[11px] font-semibold text-[#f0bf68] hover:text-[#ffe0a3] cursor-pointer transition-colors shrink-0"
        >
          {isKy ? 'Бул жерге баруу →' : 'Отправиться сюда →'}
        </button>
      </div>
    </div>
  );
};
