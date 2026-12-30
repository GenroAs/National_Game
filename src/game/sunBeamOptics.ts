export interface Vec2 {
  x: number;
  z: number;
}

export interface MirrorConfig {
  id: string;
  labelRu: string;
  labelKy: string;
  x: number;
  y: number;
  z: number;
  /** Mirror front-face normal angle in radians: n = (sin(yaw), cos(yaw)) */
  yaw: number;
  /** Initial starting angle (slightly off solution so beam bounce is immediately visible) */
  initialYaw: number;
  /** Optimal angle to hit the next mirror / seal at sunDrift=0 */
  idealYaw: number;
  /** Mirror reflective aperture radius (meters) */
  radius: number;
  /** Allowed rotation arc around initial/base orientation */
  minYaw: number;
  maxYaw: number;
}

export interface SolarSealConfig {
  id: string;
  x: number;
  y: number;
  z: number;
  normalX: number;
  normalZ: number;
  radius: number;
}

export interface CaveWallSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

export interface CavePillarObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface BeamSegmentResult {
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  /** Kind of surface where this beam segment ends */
  hitKind: 'mirror' | 'seal' | 'crystal' | 'pit_petrify' | 'wall' | 'pillar' | 'none';
  hitId: string | null;
  normalX: number;
  normalZ: number;
}

export interface CrystalTargetConfig {
  id: string;
  x: number;
  y: number; // height of suspended crystal above pit center (e.g., 4.9m)
  z: number;
  floorY: number; // pit floor where the refracted vertical beam slams down
  radius: number;
}

export interface OpticsTraceResult {
  segments: BeamSegmentResult[];
  hitMirrorIds: string[];
  sealHit: boolean;
  crystalHit: boolean;
  sunDriftRad: number;
}

/** Slow celestial sun drift angle (radians) — gentle ±3.6° sweep over ~92 seconds */
export function getSunDriftRad(elapsedSec: number): number {
  return Math.sin(elapsedSec * 0.068) * (3.6 * Math.PI / 180);
}

/** Normalize angle difference to [-PI, PI] */
export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Front-facing normal unit vector in XZ plane for a mirror at angle `yaw` */
export function getMirrorNormal(yaw: number): Vec2 {
  return { x: Math.sin(yaw), z: Math.cos(yaw) };
}

/** Compute exact mirror yaw angle needed to bounce incoming unit ray `inDir` toward `outDir` */
export function computeIdealMirrorYaw(inDir: Vec2, outDir: Vec2): number {
  const inLen = Math.hypot(inDir.x, inDir.z) || 1;
  const outLen = Math.hypot(outDir.x, outDir.z) || 1;
  const ix = inDir.x / inLen;
  const iz = inDir.z / inLen;
  const ox = outDir.x / outLen;
  const oz = outDir.z / outLen;
  // Normal bisects (-inDir) and (outDir)
  const nx = -ix + ox;
  const nz = -iz + oz;
  return Math.atan2(nx, nz);
}

/** Reflect incoming 2D unit direction across unit normal n (assuming dot(in, n) < 0) */
export function reflectRay2D(dir: Vec2, normal: Vec2): Vec2 {
  const d = dir.x * normal.x + dir.z * normal.z;
  return {
    x: dir.x - 2 * d * normal.x,
    z: dir.z - 2 * d * normal.z,
  };
}

/** Rotate a 2D unit vector by delta radians around Y axis */
export function rotateVec2(v: Vec2, rad: number): Vec2 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: v.x * c - v.z * s, z: v.x * s + v.z * c };
}

function intersectRaySegment2D(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): { t: number; nx: number; nz: number } | null {
  const sx = x2 - x1;
  const sz = z2 - z1;
  const denom = dx * sz - dz * sx;
  if (Math.abs(denom) < 1e-6) return null;
  const qpx = x1 - ox;
  const qpz = z1 - oz;
  const t = (qpx * sz - qpz * sx) / denom;
  const u = (qpx * dz - qpz * dx) / denom;
  if (t > 0.06 && u >= 0 && u <= 1) {
    const segLen = Math.hypot(sx, sz) || 1;
    let nx = -sz / segLen;
    let nz = sx / segLen;
    if (dx * nx + dz * nz > 0) {
      nx = -nx;
      nz = -nz;
    }
    return { t, nx, nz };
  }
  return null;
}

function intersectRayCircle2D(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  cx: number,
  cz: number,
  r: number
): { t: number; nx: number; nz: number } | null {
  const fx = ox - cx;
  const fz = oz - cz;
  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - r * r;
  const disc = b * b - 4 * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) * 0.5;
  if (t <= 0.08) return null;
  const hx = ox + dx * t;
  const hz = oz + dz * t;
  const nl = Math.hypot(hx - cx, hz - cz) || 1;
  return { t, nx: (hx - cx) / nl, nz: (hz - cz) / nl };
}

function intersectRayMirrorDisk(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  m: MirrorConfig
): { t: number; frontHit: boolean; nx: number; nz: number } | null {
  const n = getMirrorNormal(m.yaw);
  // Treat the bronze mirror face as a vertical plane passing through (m.x, m.z) with generous aperture
  const denom = dx * n.x + dz * n.z;
  if (Math.abs(denom) < 1e-4) return null;
  const t = ((m.x - ox) * n.x + (m.z - oz) * n.z) / denom;
  if (t <= 0.12) return null;
  const hx = ox + dx * t;
  const hz = oz + dz * t;
  const distFromCenter = Math.hypot(hx - m.x, hz - m.z);
  if (distFromCenter <= m.radius) {
    return {
      t,
      frontHit: denom < -0.08,
      nx: denom < 0 ? n.x : -n.x,
      nz: denom < 0 ? n.z : -n.z,
    };
  }
  return null;
}

function intersectRaySealDisk(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  seal: SolarSealConfig
): { t: number; nx: number; nz: number } | null {
  const denom = dx * seal.normalX + dz * seal.normalZ;
  if (denom >= -0.06) return null;
  // Physical receptor disc sits ~0.22m proud of the granite gate doors
  const sx = seal.x + seal.normalX * 0.22;
  const sz = seal.z + seal.normalZ * 0.22;
  const t = ((sx - ox) * seal.normalX + (sz - oz) * seal.normalZ) / denom;
  if (t <= 0.12) return null;
  const hx = ox + dx * t;
  const hz = oz + dz * t;
  const dist = Math.hypot(hx - sx, hz - sz);
  if (dist <= seal.radius) {
    return { t, nx: seal.normalX, nz: seal.normalZ };
  }
  return null;
}

/**
 * Trace the full cave sunbeam from the vault sky-crack through all bronze mirrors.
 * First segment falls diagonally in 3D from `source` to Mirror 1 (affected subtly by sunDrift);
 * subsequent mirror reflections travel horizontally at beamY across the cave chamber.
 */
export function traceCaveSunbeam(params: {
  sourceX: number;
  sourceY: number;
  sourceZ: number;
  entryTargetX: number;
  entryTargetY: number;
  entryTargetZ: number;
  mirrors: ReadonlyArray<MirrorConfig>;
  seal?: SolarSealConfig | null;
  crystal?: CrystalTargetConfig | null;
  walls: ReadonlyArray<CaveWallSegment>;
  pillars: ReadonlyArray<CavePillarObstacle>;
  sunDriftRad: number;
  maxBounces?: number;
  maxDist?: number;
}): OpticsTraceResult {
  const {
    sourceX,
    sourceY,
    sourceZ,
    entryTargetX,
    entryTargetY,
    entryTargetZ,
    mirrors,
    seal = null,
    crystal = null,
    walls,
    pillars,
    sunDriftRad,
    maxBounces = 10,
    maxDist = 42,
  } = params;

  const segments: BeamSegmentResult[] = [];
  const hitMirrorIds: string[] = [];
  let sealHit = false;
  let crystalHit = false;

  // Base horizontal sun direction from sky crack toward Mirror 1, subtly drifted by moving sun
  const baseDx = entryTargetX - sourceX;
  const baseDz = entryTargetZ - sourceZ;
  const baseLen = Math.hypot(baseDx, baseDz) || 1;
  const entryDir = rotateVec2({ x: baseDx / baseLen, z: baseDz / baseLen }, sunDriftRad);

  // First segment: high vault sky-crack down to Mirror 1's actual disk plane (sliding slightly with sun drift, no snapping)
  const firstMirror = mirrors[0];
  let curX = sourceX;
  let curY = sourceY;
  let curZ = sourceZ;
  let dir: Vec2 = entryDir;

  const driftOffset = Math.sin(sunDriftRad) * 0.24;
  const landX = entryTargetX + (-baseDz / baseLen) * driftOffset;
  const landZ = entryTargetZ + (baseDx / baseLen) * driftOffset;

  let firstHitDist = Infinity;
  let hitX = landX;
  let hitZ = landZ;
  let firstFrontHit = false;
  let firstN: Vec2 = { x: 0, z: 1 };
  if (firstMirror) {
    // Ray starting from a point passing through (landX, landZ) along entryDir to intersect Mirror 1's vertical plane
    const rayOx = landX - entryDir.x * 2.5;
    const rayOz = landZ - entryDir.z * 2.5;
    const planeHit = intersectRayMirrorDisk(rayOx, rayOz, entryDir.x, entryDir.z, firstMirror);
    if (planeHit) {
      firstHitDist = planeHit.t;
      hitX = rayOx + entryDir.x * planeHit.t;
      hitZ = rayOz + entryDir.z * planeHit.t;
      firstFrontHit = planeHit.frontHit;
      firstN = getMirrorNormal(firstMirror.yaw);
    }
  }

  if (firstMirror && Number.isFinite(firstHitDist)) {
    segments.push({
      fromX: sourceX,
      fromY: sourceY,
      fromZ: sourceZ,
      toX: hitX,
      toY: firstMirror.y,
      toZ: hitZ,
      hitKind: 'mirror',
      hitId: firstMirror.id,
      normalX: firstFrontHit ? firstN.x : -firstN.x,
      normalZ: firstFrontHit ? firstN.z : -firstN.z,
    });
    if (!firstFrontHit) {
      return { segments, hitMirrorIds, sealHit, crystalHit, sunDriftRad };
    }
    hitMirrorIds.push(firstMirror.id);
    curX = hitX;
    curY = firstMirror.y;
    curZ = hitZ;
    dir = reflectRay2D(dir, firstN);
  } else {
    segments.push({
      fromX: sourceX,
      fromY: sourceY,
      fromZ: sourceZ,
      toX: landX,
      toY: entryTargetY,
      toZ: landZ,
      hitKind: 'wall',
      hitId: null,
      normalX: 0,
      normalZ: 1,
    });
    return { segments, hitMirrorIds, sealHit, crystalHit, sunDriftRad };
  }

  // Subsequent reflected bounces across the cave complex
  let lastMirrorId: string | null = firstMirror.id;
  for (let b = 0; b < maxBounces; b++) {
    let bestT = maxDist;
    let bestKind: BeamSegmentResult['hitKind'] = 'none';
    let bestId: string | null = null;
    let bestNx = -dir.x;
    let bestNz = -dir.z;
    let bestMirror: MirrorConfig | null = null;
    let bestMirrorFront = false;

    // Walls
    for (const w of walls) {
      const hit = intersectRaySegment2D(curX, curZ, dir.x, dir.z, w.x1, w.z1, w.x2, w.z2);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        bestKind = 'wall';
        bestId = null;
        bestNx = hit.nx;
        bestNz = hit.nz;
        bestMirror = null;
      }
    }

    // Rock pillars
    for (const p of pillars) {
      const hit = intersectRayCircle2D(curX, curZ, dir.x, dir.z, p.x, p.z, p.radius);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        bestKind = 'pillar';
        bestId = null;
        bestNx = hit.nx;
        bestNz = hit.nz;
        bestMirror = null;
      }
    }

    // Optional Solar Seal target (legacy halls)
    if (seal) {
      const sealHitRes = intersectRaySealDisk(curX, curZ, dir.x, dir.z, seal);
      if (sealHitRes && sealHitRes.t < bestT) {
        bestT = sealHitRes.t;
        bestKind = 'seal';
        bestId = seal.id;
        bestNx = sealHitRes.nx;
        bestNz = sealHitRes.nz;
        bestMirror = null;
      }
    }

    // Optional Overhead Hanging Crystal target (unified Sulaiman-Too cave pit finale)
    if (crystal) {
      const cryHit = intersectRayCircle2D(curX, curZ, dir.x, dir.z, crystal.x, crystal.z, crystal.radius);
      if (cryHit && cryHit.t < bestT) {
        bestT = cryHit.t;
        bestKind = 'crystal';
        bestId = crystal.id;
        bestNx = cryHit.nx;
        bestNz = cryHit.nz;
        bestMirror = null;
      }
    }

    // Other bronze mirrors (avoid self-intersection)
    for (const m of mirrors) {
      if (m.id === lastMirrorId) continue;
      const hit = intersectRayMirrorDisk(curX, curZ, dir.x, dir.z, m);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        bestKind = 'mirror';
        bestId = m.id;
        bestNx = hit.nx;
        bestNz = hit.nz;
        bestMirror = m;
        bestMirrorFront = hit.frontHit;
      }
    }

    // Exact physical intersection coordinates — no auto-aim snapping to mirror centers!
    const toX = curX + dir.x * bestT;
    const toZ = curZ + dir.z * bestT;
    const toY = bestMirror
      ? bestMirror.y
      : bestKind === 'seal' && seal
        ? seal.y
        : bestKind === 'crystal' && crystal
          ? crystal.y
          : curY;

    segments.push({
      fromX: curX,
      fromY: curY,
      fromZ: curZ,
      toX,
      toY,
      toZ,
      hitKind: bestKind,
      hitId: bestId,
      normalX: bestNx,
      normalZ: bestNz,
    });

    if (bestKind === 'seal') {
      sealHit = true;
      break;
    }

    if (bestKind === 'crystal' && crystal) {
      crystalHit = true;
      // Refracted blazing column shoots STRAIGHT DOWN from the overhead crystal to petrify Döö in the central pit!
      segments.push({
        fromX: crystal.x,
        fromY: crystal.y,
        fromZ: crystal.z,
        toX: crystal.x,
        toY: crystal.floorY,
        toZ: crystal.z,
        hitKind: 'pit_petrify',
        hitId: crystal.id,
        normalX: 0,
        normalZ: 1,
      });
      break;
    }

    if (bestKind === 'mirror' && bestMirror && bestMirrorFront) {
      // Guard against infinite back-and-forth loops
      if (hitMirrorIds.filter((id) => id === bestMirror!.id).length >= 2) break;
      hitMirrorIds.push(bestMirror.id);
      lastMirrorId = bestMirror.id;
      const nextNormal = getMirrorNormal(bestMirror.yaw);
      curX = toX;
      curY = bestMirror.y;
      curZ = toZ;
      dir = reflectRay2D(dir, nextNormal);
      continue;
    }

    break;
  }

  return { segments, hitMirrorIds, sealHit, crystalHit, sunDriftRad };
}
