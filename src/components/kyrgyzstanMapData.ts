export type LonLat = readonly [number, number];

export const MAP_W = 680;
export const MAP_H = 340;
export const LON_MIN = 68.92;
export const LON_MAX = 80.62;
export const LAT_MIN = 38.96;
export const LAT_MAX = 43.52;
export const PAD_X = 22;
export const PAD_Y = 20;

export function projectKg(lon: number, lat: number): { x: number; y: number } {
  const nx = (lon - LON_MIN) / (LON_MAX - LON_MIN);
  const ny = (LAT_MAX - lat) / (LAT_MAX - LAT_MIN);
  return {
    x: Number((PAD_X + nx * (MAP_W - PAD_X * 2)).toFixed(1)),
    y: Number((PAD_Y + ny * (MAP_H - PAD_Y * 2)).toFixed(1)),
  };
}

export function toSvgPath(coords: ReadonlyArray<LonLat>, close = true): string {
  return (
    coords
      .map(([lon, lat], idx) => {
        const { x, y } = projectKg(lon, lat);
        return `${idx === 0 ? 'M' : 'L'}${x} ${y}`;
      })
      .join(' ') + (close ? ' Z' : '')
  );
}

/** Concatenates polyline chains, dropping duplicate junction vertices. */
function joinChains(...chains: ReadonlyArray<ReadonlyArray<LonLat>>): LonLat[] {
  const out: LonLat[] = [];
  for (const chain of chains) {
    for (let i = 0; i < chain.length; i++) {
      const pt = chain[i];
      if (out.length === 0) {
        out.push(pt);
        continue;
      }
      const prev = out[out.length - 1];
      if (prev[0] !== pt[0] || prev[1] !== pt[1]) {
        out.push(pt);
      }
    }
  }
  return out;
}

function rev(chain: ReadonlyArray<LonLat>): LonLat[] {
  return [...chain].reverse();
}

// =========================================================================
// Outer international border chains (clockwise from Osh-Batken-Tajikistan)
// =========================================================================
const EXT_BATKEN: LonLat[] = [
  [71.40, 39.42], // J_OSH_BAT_TJK
  [70.95, 39.55],
  [70.48, 39.62],
  [69.95, 39.52],
  [69.52, 39.58],
  [69.28, 39.78],
  [69.48, 39.96],
  [69.85, 40.04],
  [70.35, 40.12],
  [70.72, 40.08],
  [71.15, 40.04],
  [71.50, 40.14],
  [71.96, 40.22],
  [72.18, 40.28], // J_OSH_BAT_UZB
];

const EXT_OSH_W: LonLat[] = [
  [72.18, 40.28], // J_OSH_BAT_UZB
  [72.42, 40.34],
  [72.82, 40.52],
  [72.76, 40.68], // J_JAL_OSH_UZB
];

const EXT_JALALABAD: LonLat[] = [
  [72.76, 40.68], // J_JAL_OSH_UZB
  [72.42, 40.96],
  [72.18, 41.22],
  [71.88, 41.48],
  [71.38, 41.30],
  [70.98, 41.22],
  [70.50, 41.48],
  [70.75, 41.72],
  [71.15, 41.96], // J_TAL_JAL_UZB
];

const EXT_TALAS: LonLat[] = [
  [71.15, 41.96], // J_TAL_JAL_UZB
  [70.92, 42.22],
  [71.15, 42.48],
  [71.68, 42.74],
  [72.25, 42.85],
  [72.88, 42.75],
  [73.45, 42.72], // J_CHU_TAL_KAZ
];

const EXT_CHUY: LonLat[] = [
  [73.45, 42.72], // J_CHU_TAL_KAZ
  [73.82, 42.96],
  [74.08, 43.18],
  [74.35, 43.22],
  [74.72, 43.08],
  [75.20, 42.88],
  [75.68, 42.84],
  [76.22, 42.92], // J_CHU_ISS_KAZ
];

const EXT_ISSYKKUL: LonLat[] = [
  [76.22, 42.92], // J_CHU_ISS_KAZ
  [76.85, 42.95],
  [77.45, 42.96],
  [78.08, 42.98],
  [78.62, 42.92],
  [79.22, 42.78],
  [79.72, 42.58],
  [80.18, 42.45],
  [80.26, 42.22],
  [80.02, 42.02],
  [79.42, 41.86],
  [78.72, 41.60],
  [78.18, 41.35],
  [77.52, 41.18],
  [76.95, 41.00], // J_ISS_NAR_CHN
];

const EXT_NARYN: LonLat[] = [
  [76.95, 41.00], // J_ISS_NAR_CHN
  [76.50, 40.76],
  [75.95, 40.58],
  [75.42, 40.48],
  [75.05, 40.32], // J_NAR_OSH_CHN
];

const EXT_OSH_S: LonLat[] = [
  [75.05, 40.32], // J_NAR_OSH_CHN
  [74.75, 40.06],
  [74.38, 39.88],
  [73.98, 39.68],
  [73.92, 39.42],
  [73.50, 39.28],
  [72.92, 39.18],
  [72.42, 39.24],
  [71.95, 39.32],
  [71.40, 39.42], // J_OSH_BAT_TJK
];

export const KYRGYZSTAN_OUTER_BORDER: LonLat[] = joinChains(
  EXT_BATKEN,
  EXT_OSH_W,
  EXT_JALALABAD,
  EXT_TALAS,
  EXT_CHUY,
  EXT_ISSYKKUL,
  EXT_NARYN,
  EXT_OSH_S
);

// =========================================================================
// Shared internal oblast borders (each chain defined ONCE => zero gaps!)
// =========================================================================
const INT_TAL_JAL: LonLat[] = [
  [71.15, 41.96],
  [71.75, 42.02],
  [72.42, 42.06],
  [73.12, 42.16],
  [73.32, 42.22],
];

const INT_CHU_TAL: LonLat[] = [
  [73.45, 42.72],
  [73.48, 42.50],
  [73.32, 42.22],
];

const INT_CHU_JAL: LonLat[] = [
  [73.32, 42.22],
  [73.68, 42.12],
  [74.08, 42.08],
];

const INT_CHU_NAR: LonLat[] = [
  [74.08, 42.08],
  [74.55, 42.24],
  [75.10, 42.34],
  [75.60, 42.36],
  [76.02, 42.38],
];

const INT_CHU_ISS: LonLat[] = [
  [76.22, 42.92],
  [76.14, 42.68],
  [76.02, 42.38],
];

const INT_ISS_NAR: LonLat[] = [
  [76.02, 42.38],
  [76.35, 42.05],
  [76.82, 41.88],
  [77.15, 41.68],
  [77.08, 41.36],
  [76.95, 41.00],
];

const INT_JAL_NAR: LonLat[] = [
  [74.08, 42.08],
  [74.05, 41.72],
  [73.92, 41.38],
  [73.92, 41.02],
];

const INT_JAL_OSH: LonLat[] = [
  [72.76, 40.68],
  [73.22, 40.82],
  [73.62, 40.94],
  [73.92, 41.02],
];

const INT_NAR_OSH: LonLat[] = [
  [73.92, 41.02],
  [74.18, 40.84],
  [74.48, 40.62],
  [74.76, 40.44],
  [75.05, 40.32],
];

const INT_OSH_BAT: LonLat[] = [
  [72.18, 40.28],
  [71.95, 39.96],
  [71.68, 39.68],
  [71.40, 39.42],
];

export const INTERNAL_OBLAST_BORDERS: ReadonlyArray<ReadonlyArray<LonLat>> = [
  INT_TAL_JAL,
  INT_CHU_TAL,
  INT_CHU_JAL,
  INT_CHU_NAR,
  INT_CHU_ISS,
  INT_ISS_NAR,
  INT_JAL_NAR,
  INT_JAL_OSH,
  INT_NAR_OSH,
  INT_OSH_BAT,
];

export type OblastId =
  | 'chuy'
  | 'talas'
  | 'issyk_kul'
  | 'naryn'
  | 'jalal_abad'
  | 'osh'
  | 'batken';

export interface OblastDef {
  id: OblastId;
  nameRu: string;
  nameKy: string;
  labelLon: number;
  labelLat: number;
  polygon: LonLat[];
  baseFill: string;
  activeFill: string;
}

export const KYRGYZSTAN_OBLASTS: ReadonlyArray<OblastDef> = [
  {
    id: 'batken',
    nameRu: 'Баткенская',
    nameKy: 'Баткен',
    labelLon: 70.62,
    labelLat: 39.84,
    polygon: joinChains(EXT_BATKEN, INT_OSH_BAT),
    baseFill: '#18202c',
    activeFill: '#2b2824',
  },
  {
    id: 'jalal_abad',
    nameRu: 'Джалал-Абадская',
    nameKy: 'Жалал-Абад',
    labelLon: 72.52,
    labelLat: 41.52,
    polygon: joinChains(EXT_JALALABAD, INT_TAL_JAL, INT_CHU_JAL, INT_JAL_NAR, rev(INT_JAL_OSH)),
    baseFill: '#1a2330',
    activeFill: '#2b2824',
  },
  {
    id: 'talas',
    nameRu: 'Таласская',
    nameKy: 'Талас',
    labelLon: 72.18,
    labelLat: 42.34,
    polygon: joinChains(EXT_TALAS, INT_CHU_TAL, rev(INT_TAL_JAL)),
    baseFill: '#1c2635',
    activeFill: '#2b2824',
  },
  {
    id: 'chuy',
    nameRu: 'Чуйская',
    nameKy: 'Чүй',
    labelLon: 74.55,
    labelLat: 42.54,
    polygon: joinChains(EXT_CHUY, INT_CHU_ISS, rev(INT_CHU_NAR), rev(INT_CHU_JAL), rev(INT_CHU_TAL)),
    baseFill: '#1d2736',
    activeFill: '#33291c',
  },
  {
    id: 'issyk_kul',
    nameRu: 'Иссык-Кульская',
    nameKy: 'Ысык-Көл',
    labelLon: 77.78,
    labelLat: 41.94,
    polygon: joinChains(EXT_ISSYKKUL, rev(INT_ISS_NAR), rev(INT_CHU_ISS)),
    baseFill: '#192434',
    activeFill: '#2b2824',
  },
  {
    id: 'naryn',
    nameRu: 'Нарынская',
    nameKy: 'Нарын',
    labelLon: 75.04,
    labelLat: 41.40,
    polygon: joinChains(INT_CHU_NAR, INT_ISS_NAR, EXT_NARYN, rev(INT_NAR_OSH), rev(INT_JAL_NAR)),
    baseFill: '#1b222e',
    activeFill: '#35291a',
  },
  {
    id: 'osh',
    nameRu: 'Ошская',
    nameKy: 'Ош',
    labelLon: 73.22,
    labelLat: 40.02,
    polygon: joinChains(EXT_OSH_W, INT_JAL_OSH, INT_NAR_OSH, EXT_OSH_S, rev(INT_OSH_BAT)),
    baseFill: '#1a212d',
    activeFill: '#2b2824',
  },
];

// =========================================================================
// Inland waters & major rivers
// =========================================================================
export const ISSYK_KUL_POLY: ReadonlyArray<LonLat> = [
  [76.19, 42.46],
  [76.48, 42.63],
  [76.95, 42.70],
  [77.52, 42.69],
  [78.02, 42.66],
  [78.32, 42.54],
  [78.18, 42.36],
  [77.82, 42.19],
  [77.26, 42.16],
  [76.72, 42.22],
  [76.30, 42.33],
];

export const SONG_KUL_POLY: ReadonlyArray<LonLat> = [
  [75.01, 41.86],
  [75.15, 41.93],
  [75.34, 41.89],
  [75.33, 41.79],
  [75.14, 41.75],
  [75.00, 41.80],
];

export const CHATYR_KOL_POLY: ReadonlyArray<LonLat> = [
  [75.18, 40.63],
  [75.31, 40.67],
  [75.46, 40.63],
  [75.41, 40.57],
  [75.23, 40.57],
];

export const TOKTOGUL_POLY: ReadonlyArray<LonLat> = [
  [72.68, 41.80],
  [72.88, 41.89],
  [73.12, 41.84],
  [73.08, 41.72],
  [72.82, 41.71],
];

// Subtle cartographic river strokes (Naryn & Chuy rivers)
export const MAJOR_RIVERS: ReadonlyArray<ReadonlyArray<LonLat>> = [
  // Naryn River (upper Tian Shan -> Naryn -> Kazarman -> Toktogul -> Fergana)
  [
    [77.38, 41.68],
    [76.62, 41.52],
    [75.99, 41.43],
    [75.25, 41.44],
    [74.45, 41.40],
    [73.76, 41.42],
    [73.12, 41.76],
    [72.68, 41.74],
    [72.24, 41.32],
    [71.88, 41.05],
  ],
  // Chuy River (Kochkor -> Boom Gorge -> Tokmok -> Bishkek border)
  [
    [75.72, 42.20],
    [75.95, 42.44],
    [75.88, 42.68],
    [75.48, 42.84],
    [74.88, 42.98],
    [74.26, 43.16],
  ],
];

// Subtle Tian Shan / Alai mountain ridge contours
export const MOUNTAIN_RIDGES: ReadonlyArray<ReadonlyArray<LonLat>> = [
  [
    [71.6, 42.50],
    [72.8, 42.38],
    [74.1, 42.42],
    [75.3, 42.40],
  ],
  [
    [76.4, 42.02],
    [77.3, 42.04],
    [78.4, 42.16],
    [79.4, 42.28],
  ],
  [
    [74.3, 41.18],
    [75.4, 41.26],
    [76.7, 41.38],
    [78.0, 41.62],
  ],
  [
    [70.2, 39.78],
    [71.6, 39.64],
    [73.0, 39.62],
    [74.2, 39.88],
  ],
  [
    [71.6, 41.06],
    [72.9, 41.24],
    [74.0, 41.52],
  ],
];

// Real A365 Highway Route: Burana Tower -> Tokmok -> Kemin -> Boom Gorge -> Balykchy -> Kochkor -> Dolon Pass -> Naryn -> At-Bashy -> Kara-Koyun -> Tash-Rabat (~435 km)
export const A365_REAL_ROUTE: ReadonlyArray<LonLat> = [
  [75.250, 42.746], // Burana Tower
  [75.292, 42.838], // Tokmok
  [75.660, 42.790], // Kemin
  [75.885, 42.635], // Boom Gorge north
  [76.020, 42.495], // Boom Gorge south
  [76.175, 42.455], // Balykchy
  [75.950, 42.340], // Kyzyl-Oi / Orto-Tokoy bend
  [75.752, 42.212], // Kochkor
  [75.720, 42.020], // Sary-Bulak
  [75.722, 41.842], // Dolon Pass (3 030 m)
  [75.840, 41.630], // Ottuk
  [75.991, 41.429], // Naryn
  [75.860, 41.280], // Dostuk
  [75.802, 41.170], // At-Bashy
  [75.560, 41.020], // Ak-Muz / A365 Torugart road
  [75.385, 40.922], // Kara-Koyun gorge turnoff
  [75.290, 40.822], // Tash-Rabat (gravel track, final ~15 km)
];

// Waypoint stops along A365 for subtle map ticks
export const A365_STOPS: ReadonlyArray<{
  lon: number;
  lat: number;
  labelRu: string;
  labelKy: string;
  dx: number;
  dy: number;
  anchor: 'start' | 'middle' | 'end';
}> = [
  { lon: 76.175, lat: 42.455, labelRu: 'Балыкчы', labelKy: 'Балыкчы', dx: 6, dy: 11, anchor: 'start' },
  { lon: 75.752, lat: 42.212, labelRu: 'Кочкор', labelKy: 'Кочкор', dx: -7, dy: 2, anchor: 'end' },
  { lon: 75.991, lat: 41.429, labelRu: 'Нарын', labelKy: 'Нарын', dx: 8, dy: 3, anchor: 'start' },
  { lon: 75.802, lat: 41.170, labelRu: 'Ат-Башы', labelKy: 'Ат-Башы', dx: 7, dy: 6, anchor: 'start' },
];

export const REFERENCE_CITIES: ReadonlyArray<{
  lon: number;
  lat: number;
  labelRu: string;
  labelKy: string;
  dx: number;
  dy: number;
  anchor: 'start' | 'middle' | 'end';
  capital?: boolean;
}> = [
  { lon: 74.59, lat: 42.87, labelRu: 'Бишкек', labelKy: 'Бишкек', dx: -8, dy: -5, anchor: 'end', capital: true },
  { lon: 72.79, lat: 40.53, labelRu: 'Ош', labelKy: 'Ош', dx: -7, dy: 4, anchor: 'end' },
  { lon: 72.99, lat: 40.93, labelRu: 'Джалал-Абад', labelKy: 'Жалал-Абад', dx: -7, dy: -6, anchor: 'end' },
  { lon: 78.39, lat: 42.49, labelRu: 'Каракол', labelKy: 'Каракол', dx: 7, dy: 4, anchor: 'start' },
  { lon: 72.24, lat: 42.52, labelRu: 'Талас', labelKy: 'Талас', dx: -6, dy: -5, anchor: 'end' },
  { lon: 70.82, lat: 40.06, labelRu: 'Баткен', labelKy: 'Баткен', dx: 0, dy: 12, anchor: 'middle' },
];

// Scale bar: at lat 41.2°N, 1° lon ≈ 83.8 km -> 200 km ≈ 2.387° lon
export const SCALE_BAR_200KM_PX =
  projectKg(70 + 2.387, 40).x - projectKg(70, 40).x;
