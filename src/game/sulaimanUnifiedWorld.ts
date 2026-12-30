import * as THREE from 'three';
import {
  UNIFIED_BEAM_HEIGHT,
  UNIFIED_CELL,
  UNIFIED_COLS,
  UNIFIED_CRYSTAL,
  UNIFIED_GRID,
  UNIFIED_MIRROR_RADIUS,
  UNIFIED_PILLARS,
  UNIFIED_PROPS,
  UNIFIED_ROWS,
  UNIFIED_SUN_SOURCE,
  gridToWorld,
  isWalkableTile,
} from './sulaimanUnifiedMap';
import { BeamSegmentResult, MirrorConfig } from './sunBeamOptics';
import { DooState } from './dooAI';
import { ActiveSulaimanScare } from './sulaimanScares';

export interface ThrownRockVisual {
  x: number;
  y: number;
  z: number;
  active: boolean;
}

export interface UnifiedCaveWorld {
  group: THREE.Group;
  syncMirrors: (mirrors: ReadonlyArray<MirrorConfig>, activeMirrorId: string | null) => void;
  syncBeams: (
    segments: ReadonlyArray<BeamSegmentResult>,
    elapsed: number,
    crystalHit: boolean,
    sunStrength: number
  ) => void;
  syncCrystalState: (charge: number, petrified: boolean, elapsed: number, sunStrength: number) => void;
  syncDoo: (doo: DooState, elapsed: number, catchLunge?: number) => void;
  getDooFaceWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  warmTextures: (renderer: THREE.WebGLRenderer) => void;
  syncRocks: (rocks: ReadonlyArray<ThrownRockVisual>) => void;
  syncScares: (
    active: ActiveSulaimanScare | null,
    pilePos: { x: number; z: number; visible: boolean },
    elapsed?: number
  ) => void;
  updateAtmosphere: (elapsed: number) => void;
  dispose: () => void;
}

/** Smooth continuous spatial height variation for natural limestone flow */
function smoothWave(x: number, y: number, z: number): number {
  return (
    Math.sin(x * 0.85 + y * 0.5) * 0.4 +
    Math.cos(z * 0.8 - y * 0.45) * 0.35 +
    Math.sin((x - z) * 1.45 + y * 0.9) * 0.25
  );
}

/** Shared cave ceiling height so roof, wall crowns, and stalactites meet seamlessly with zero gaps */
function vaultHeightAt(x: number, z: number, pitX: number, pitZ: number): number {
  const distPit = Math.hypot(x - pitX, z - pitZ);
  const domeLift = Math.max(0, 1 - distPit / 9.8);
  // Tunnels stay comfortably >= 5.95m high so 3.45-3.85m overview cameras NEVER clip above the ceiling!
  const baseH = 6.25 + domeLift * domeLift * 2.45;
  const n = smoothWave(x * 0.55, 0.2, z * 0.55) * 0.32;
  return baseH + n;
}

/**
 * Build ONE continuous, seamlessly curved cave wall shell directly from UNIFIED_GRID
 * using a Gaussian-blurred density field + Marching Squares contour extraction!
 * Zero stacked cylinders, zero square box corners, smooth organic floor-to-vault arch.
 */
function buildContinuousCaveWallGeo(pitX: number, pitZ: number): THREE.BufferGeometry {
  const sub = 3; // 3x3 samples per tile for buttery smooth sweeping curves
  const sw = UNIFIED_COLS * sub + 1;
  const sh = UNIFIED_ROWS * sub + 1;

  // 1) Initial binary field: 1.0 = rock, 0.0 = open cave space
  const field = new Float32Array(sw * sh);
  for (let sy = 0; sy < sh; sy++) {
    const r = Math.min(UNIFIED_ROWS - 1, Math.max(0, Math.floor(sy / sub)));
    for (let sx = 0; sx < sw; sx++) {
      const c = Math.min(UNIFIED_COLS - 1, Math.max(0, Math.floor(sx / sub)));
      field[sy * sw + sx] = UNIFIED_GRID[r][c] === 'rock' ? 1.0 : 0.0;
    }
  }

  // 2) Smooth 4 passes with 3x3 binomial blur so EVERY corner melts into a natural cave arc
  const next = new Float32Array(sw * sh);
  for (let pass = 0; pass < 4; pass++) {
    for (let sy = 0; sy < sh; sy++) {
      for (let sx = 0; sx < sw; sx++) {
        let sum = 0;
        let wsum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = Math.max(0, Math.min(sh - 1, sy + dy));
          const wy = dy === 0 ? 2 : 1;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = Math.max(0, Math.min(sw - 1, sx + dx));
            const wx = dx === 0 ? 2 : 1;
            const w = wx * wy;
            sum += field[ny * sw + nx] * w;
            wsum += w;
          }
        }
        next[sy * sw + sx] = sum / wsum;
      }
    }
    field.set(next);
  }

  const sampleToWorld = (sx: number, sy: number) => ({
    x: (sx / sub - UNIFIED_COLS * 0.5) * UNIFIED_CELL,
    z: (sy / sub - UNIFIED_ROWS * 0.5) * UNIFIED_CELL,
  });

  // Bilinear field lookup for C1-continuous normals & zero-seam segment joins
  const sampleField = (fx: number, fy: number): number => {
    const cx = Math.max(0, Math.min(sw - 1.001, fx));
    const cy = Math.max(0, Math.min(sh - 1.001, fy));
    const ix = Math.floor(cx);
    const iy = Math.floor(cy);
    const tx = cx - ix;
    const ty = cy - iy;
    const v00 = field[iy * sw + ix];
    const v10 = field[iy * sw + (ix + 1)];
    const v01 = field[(iy + 1) * sw + ix];
    const v11 = field[(iy + 1) * sw + (ix + 1)];
    return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
  };

  // 3) Marching Squares iso-contour segments (level = 0.52 keeps corridors spacious while rounding all bends)
  const level = 0.52;
  const gradAt = (sx: number, sy: number): { nx: number; nz: number } => {
    const eps = 0.65;
    // Points FROM rock (1) TOWARD open cave air (0)
    const gx = -(sampleField(sx + eps, sy) - sampleField(sx - eps, sy));
    const gz = -(sampleField(sx, sy + eps) - sampleField(sx, sy - eps));
    const len = Math.hypot(gx, gz) || 1;
    return { nx: gx / len, nz: gz / len };
  };

  const interp = (a: number, b: number) => {
    const d = b - a;
    if (Math.abs(d) < 1e-5) return 0.5;
    return Math.max(0, Math.min(1, (level - a) / d));
  };

  interface ContourSeg {
    ax: number; az: number; anX: number; anZ: number;
    bx: number; bz: number; bnX: number; bnZ: number;
    uA: number; uB: number;
  }
  const segs: ContourSeg[] = [];

  for (let sy = 0; sy < sh - 1; sy++) {
    for (let sx = 0; sx < sw - 1; sx++) {
      const v0 = field[sy * sw + sx];             // top-left
      const v1 = field[sy * sw + (sx + 1)];       // top-right
      const v2 = field[(sy + 1) * sw + (sx + 1)]; // bottom-right
      const v3 = field[(sy + 1) * sw + sx];       // bottom-left

      const idx =
        (v0 >= level ? 8 : 0) |
        (v1 >= level ? 4 : 0) |
        (v2 >= level ? 2 : 0) |
        (v3 >= level ? 1 : 0);
      if (idx === 0 || idx === 15) continue;

      const edgePt = (e: number): { sx: number; sy: number } => {
        if (e === 0) return { sx: sx + interp(v0, v1), sy };
        if (e === 1) return { sx: sx + 1, sy: sy + interp(v1, v2) };
        if (e === 2) return { sx: sx + interp(v3, v2), sy: sy + 1 };
        return { sx, sy: sy + interp(v0, v3) };
      };

      const pairs: Array<[number, number]> = [];
      switch (idx) {
        case 1: case 14: pairs.push([3, 2]); break;
        case 2: case 13: pairs.push([2, 1]); break;
        case 3: case 12: pairs.push([3, 1]); break;
        case 4: case 11: pairs.push([0, 1]); break;
        case 5: pairs.push([3, 0], [2, 1]); break;
        case 6: case 9: pairs.push([0, 2]); break;
        case 7: case 8: pairs.push([3, 0]); break;
        case 10: pairs.push([0, 1], [3, 2]); break;
      }

      for (const [ea, eb] of pairs) {
        const pa = edgePt(ea);
        const pb = edgePt(eb);
        const wa = sampleToWorld(pa.sx, pa.sy);
        const wb = sampleToWorld(pb.sx, pb.sy);
        const na = gradAt(pa.sx, pa.sy);
        const nb = gradAt(pb.sx, pb.sy);

        // Ensure winding always faces inward into cave air (cross product with normal points +Y)
        const tx = wb.x - wa.x;
        const tz = wb.z - wa.z;
        const midNx = (na.nx + nb.nx) * 0.5;
        const midNz = (na.nz + nb.nz) * 0.5;
        const crossY = tz * midNx - tx * midNz;
        // Dominant tangent-axis UV projection prevents texture stretching along diagonal bends!
        const useX = Math.abs(midNz) >= Math.abs(midNx);
        const uA = (useX ? wa.x : wa.z) * 0.28;
        const uB = (useX ? wb.x : wb.z) * 0.28;
        if (crossY >= 0) {
          segs.push({ ax: wa.x, az: wa.z, anX: na.nx, anZ: na.nz, bx: wb.x, bz: wb.z, bnX: nb.nx, bnZ: nb.nz, uA, uB });
        } else {
          segs.push({ ax: wb.x, az: wb.z, anX: nb.nx, anZ: nb.nz, bx: wa.x, bz: wa.z, bnX: na.nx, bnZ: na.nz, uA: uB, uB: uA });
        }
      }
    }
  }

  // 4) Extrude smooth curved vertical wall ribbon from floor (-0.15m) up into the cave vault crown
  // Positive offset pushes FROM rock INTO cave air — concave floor cove, wider mid-body, inward-curving arch overhead!
  const yFracs = [0.0, 0.08, 0.2, 0.36, 0.54, 0.72, 0.88, 1.0];
  const inwardOffsets = [0.22, 0.06, -0.05, -0.06, 0.04, 0.28, 0.64, 1.02];
  const rings = yFracs.length;

  // Approximate normal Y tilt from vertical profile slope so lighting curves seamlessly from floor into ceiling
  const nySlopes = yFracs.map((_, k) => {
    const k0 = Math.max(0, k - 1);
    const k1 = Math.min(rings - 1, k + 1);
    const dOff = inwardOffsets[k1] - inwardOffsets[k0];
    const dY = Math.max(0.1, (yFracs[k1] - yFracs[k0]) * 6.8);
    // Inward wall surface pushed by +dOff as y rises has outward normal tilting DOWN (-ny)
    return -dOff / dY;
  });

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  for (const s of segs) {
    // Match exact local roof height + 0.35m tuck so wall crown fuses seamlessly into dome ceiling
    const topA = vaultHeightAt(s.ax, s.az, pitX, pitZ) + 0.35;
    const topB = vaultHeightAt(s.bx, s.bz, pitX, pitZ) + 0.35;
    for (let k = 0; k < rings; k++) {
      const f = yFracs[k];
      const yA = -0.15 + f * (topA + 0.15);
      const yB = -0.15 + f * (topB + 0.15);
      const baseOff = inwardOffsets[k];
      const wA = smoothWave(s.ax, yA, s.az) * 0.14;
      const wB = smoothWave(s.bx, yB, s.bz) * 0.14;
      const offA = baseOff + wA;
      const offB = baseOff + wB;

      positions.push(s.ax + s.anX * offA, yA, s.az + s.anZ * offA);
      positions.push(s.bx + s.bnX * offB, yB, s.bz + s.bnZ * offB);

      // Analytical C1-smooth inward normal (eliminates vertical flat-strip banding!)
      const ny = nySlopes[k];
      const lenA = Math.hypot(s.anX, ny, s.anZ) || 1;
      const lenB = Math.hypot(s.bnX, ny, s.bnZ) || 1;
      normals.push(s.anX / lenA, ny / lenA, s.anZ / lenA);
      normals.push(s.bnX / lenB, ny / lenB, s.bnZ / lenB);

      uvs.push(s.uA, f * 2.6);
      uvs.push(s.uB, f * 2.6);
    }
    for (let k = 0; k < rings - 1; k++) {
      const a0 = vertOffset + k * 2;
      const b0 = a0 + 1;
      const a1 = a0 + 2;
      const b1 = a0 + 3;
      indices.push(a0, b0, a1, b0, b1, a1);
    }
    vertOffset += rings * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Smooth high vaulted cave roof comfortably ABOVE all overview cameras (min height ~5.95m, pit dome ~8.7m!) */
function createCaveVaultGeo(width: number, depth: number, segX: number, segZ: number, pitX: number, pitZ: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, vaultHeightAt(x, z, pitX, pitZ));
  }
  geo.computeVertexNormals();
  return geo;
}

/** Subtly sculpted damp cavern floor strictly below the pit disk (-0.03m) so zero z-fighting ever happens */
function createCaveFloorGeo(width: number, depth: number, segX: number, segZ: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, -0.04 + Math.sin(x * 0.45) * Math.cos(z * 0.4) * 0.015);
  }
  geo.computeVertexNormals();
  return geo;
}

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function createDarkLimestoneTextures(maxAniso: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext('2d')!;

  // Base slate-ochre stratified limestone
  ctx.fillStyle = '#332f2c';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#7e7e7e';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#e0e0e0';
  rctx.fillRect(0, 0, size, size);

  // 1) Wavy sedimentary rock strata bands (warm iron-oxide brown, grey limestone, dark charcoal seams)
  for (let y = 0; y < size; y += 2) {
    const strata =
      Math.sin(y * 0.045) * 18 +
      Math.sin(y * 0.14 + 1.3) * 11 +
      Math.cos(y * 0.31) * 7 +
      (hash2(0.5, y) - 0.5) * 10;
    const warm = Math.sin(y * 0.075) * 10;
    const r = Math.max(22, Math.min(92, Math.round(58 + strata + warm)));
    const g = Math.max(20, Math.min(82, Math.round(52 + strata * 0.92 + warm * 0.35)));
    const b = Math.max(20, Math.min(78, Math.round(49 + strata * 0.85 - warm * 0.35)));

    // Slight sinusoidal horizontal warping per strata slice
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, size, 3);

    const bv = Math.max(25, Math.min(235, Math.round(128 + strata * 2.4)));
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(0, y, size, 3);
  }

  // 2) Chiseled stone block / karst ledge patches for crisp close-up texture relief under candlelight
  for (let i = 0; i < 420; i++) {
    const x = hash2(i, 1.1) * size;
    const y = hash2(i, 2.7) * size;
    const w = 18 + hash2(i, 4.3) * 58;
    const h = 8 + hash2(i, 5.9) * 28;
    const dark = i % 3 !== 0;
    ctx.fillStyle = dark
      ? `rgba(14,12,11,${0.12 + hash2(i, 7.2) * 0.2})`
      : `rgba(128,116,102,${0.1 + hash2(i, 8.4) * 0.14})`;
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, h * 0.5, (hash2(i, 9.1) - 0.5) * 0.25, 0, Math.PI * 2);
    ctx.fill();

    const bv = dark ? 42 : 212;
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
    bctx.beginPath();
    bctx.ellipse(x, y, w * 0.5, h * 0.5, (hash2(i, 9.1) - 0.5) * 0.25, 0, Math.PI * 2);
    bctx.fill();
  }

  // 3) Wet mineral seepage streaks & damp glossy veins running vertically down the rock
  for (let i = 0; i < 52; i++) {
    const sx = hash2(i, 11.4) * size;
    const sy = hash2(i, 12.8) * size * 0.45;
    const sh = 120 + hash2(i, 14.2) * 290;
    const sw = 4 + hash2(i, 15.6) * 14;
    const grad = ctx.createLinearGradient(sx, sy, sx, sy + sh);
    grad.addColorStop(0, 'rgba(12,16,20,0.46)');
    grad.addColorStop(0.65, 'rgba(14,18,22,0.28)');
    grad.addColorStop(1, 'rgba(14,18,22,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, sw, sh);

    // Glossy wet streak in roughness map (darker = smoother/shinier under candlelight!)
    const rgrad = rctx.createLinearGradient(sx, sy, sx, sy + sh);
    rgrad.addColorStop(0, 'rgba(48,48,48,0.85)');
    rgrad.addColorStop(0.7, 'rgba(85,85,85,0.65)');
    rgrad.addColorStop(1, 'rgba(220,220,220,0)');
    rctx.fillStyle = rgrad;
    rctx.fillRect(sx, sy, sw + 2, sh);
  }

  // 4) Pale calcite mineral veins & hairline rock fractures
  for (let i = 0; i < 34; i++) {
    let cx = hash2(i, 21.3) * size;
    let cy = hash2(i, 22.9) * size;
    const isVein = i % 3 === 0;
    ctx.strokeStyle = isVein ? 'rgba(156,144,126,0.28)' : 'rgba(8,7,6,0.68)';
    ctx.lineWidth = isVein ? 1.4 : 2.2;
    bctx.strokeStyle = isVein ? 'rgba(225,225,225,0.35)' : 'rgba(12,12,12,0.85)';
    bctx.lineWidth = isVein ? 1.8 : 3.0;
    ctx.beginPath();
    bctx.beginPath();
    ctx.moveTo(cx, cy);
    bctx.moveTo(cx, cy);
    const segs = 6 + (i % 5);
    for (let s = 0; s < segs; s++) {
      cx += (hash2(i * 17 + s, 3.3) - 0.5) * 44;
      cy += (hash2(i * 19 + s, 6.7) - 0.3) * 32;
      ctx.lineTo(cx, cy);
      bctx.lineTo(cx, cy);
    }
    ctx.stroke();
    bctx.stroke();
  }

  // 5) Fine damp mineral grain speckles so up-close walls never look smooth or flat
  for (let i = 0; i < 3800; i++) {
    const x = hash2(i, 41.2) * size;
    const y = hash2(i, 47.8) * size;
    const sz = 1 + (i % 3);
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(148,136,120,0.22)'
        : i % 7 === 0
          ? 'rgba(42,56,38,0.18)'
          : 'rgba(6,5,5,0.38)';
    ctx.fillRect(x, y, sz, sz);
    const bv = i % 2 === 0 ? 35 : 225;
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.36)`;
    bctx.fillRect(x, y, sz, sz);
  }

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAniso;

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = maxAniso;

  const roughness = new THREE.CanvasTexture(rc);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.anisotropy = maxAniso;

  return { albedo, bump, roughness };
}

function createSolarSigilTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  ctx.strokeStyle = '#ffd074';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
    ctx.lineTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
    ctx.stroke();
  }
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.stroke();
  for (const ang of [Math.PI / 4, (3 * Math.PI) / 4]) {
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(ang) * 34, cy - Math.sin(ang) * 34);
    ctx.lineTo(cx + Math.cos(ang) * 34, cy + Math.sin(ang) * 34);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,246,214,1)');
  grad.addColorStop(0.35, 'rgba(255,198,108,0.65)');
  grad.addColorStop(1, 'rgba(255,165,65,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

interface MirrorRig {
  id: string;
  turntable: THREE.Group;
  faceMat: THREE.MeshStandardMaterial;
  rimHighlightMat: THREE.MeshStandardMaterial;
}

interface BeamVisualSlot {
  coreMesh: THREE.Mesh;
  glowMesh: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  glowMat: THREE.MeshBasicMaterial;
  flareLight: THREE.PointLight;
  spotDisc: THREE.Mesh;
  spotMat: THREE.MeshBasicMaterial;
}

export function buildUnifiedCaveWorld(
  initialMirrors: ReadonlyArray<MirrorConfig>,
  maxAnisotropy: number
): UnifiedCaveWorld {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const tg = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const tm = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const tt = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  const rockPack = createDarkLimestoneTextures(maxAnisotropy);
  const wallTex = tt(rockPack.albedo);
  const bumpTex = tt(rockPack.bump);
  const roughTex = tt(rockPack.roughness);
  wallTex.repeat.set(1.25, 1.0);
  bumpTex.repeat.set(1.25, 1.0);
  roughTex.repeat.set(1.25, 1.0);

  const floorTex = tt(rockPack.albedo.clone());
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.wrapS = THREE.RepeatWrapping;
  floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(12, 14);
  floorTex.needsUpdate = true;

  const glowSprite = tt(createGlowSpriteTexture());
  const shadowTex = tt(createContactShadowTexture());
  const sigilTex = tt(createSolarSigilTexture(maxAnisotropy));

  const wallMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#a89f96',
      map: wallTex,
      bumpMap: bumpTex,
      bumpScale: 0.42,
      roughnessMap: roughTex,
      roughness: 0.92,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  );
  const wetStoneMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#6b6762',
      map: wallTex,
      bumpMap: bumpTex,
      bumpScale: 0.34,
      roughnessMap: roughTex,
      roughness: 0.72,
      metalness: 0.14,
    })
  );
  const floorMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#7e766e',
      map: floorTex,
      bumpMap: bumpTex,
      bumpScale: 0.24,
      roughnessMap: roughTex,
      roughness: 0.94,
      metalness: 0.06,
    })
  );
  const pitFloorMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#6e5e52',
      map: floorTex,
      bumpMap: bumpTex,
      bumpScale: 0.26,
      roughness: 0.94,
      metalness: 0.05,
    })
  );
  const poolMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#0e1d26',
      emissive: '#060f16',
      emissiveIntensity: 0.28,
      roughness: 0.08,
      metalness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const woodMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#342419',
      roughness: 0.95,
      metalness: 0.04,
    })
  );
  const ironMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#26292f',
      roughness: 0.56,
      metalness: 0.82,
    })
  );
  const boneMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#8f8472',
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const bronzeDarkMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#5a3d20',
      roughness: 0.45,
      metalness: 0.86,
    })
  );
  const bronzeBrightMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#c48d48',
      roughness: 0.26,
      metalness: 0.92,
    })
  );
  const plinthStoneMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#393634',
      bumpMap: bumpTex,
      bumpScale: 0.1,
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  const contactShadowMat = tm(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );

  // ---- 1) Smooth Continuous Floor, High Vaulted Roof & Marching-Squares Curved Cave Walls ----
  const mapW = UNIFIED_COLS * UNIFIED_CELL;
  const mapD = UNIFIED_ROWS * UNIFIED_CELL;

  const floor = new THREE.Mesh(tg(createCaveFloorGeo(mapW + 4, mapD + 4, 28, 34)), floorMat);
  floor.receiveShadow = true;
  group.add(floor);

  const ceilMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#5a5550',
      map: floorTex,
      bumpMap: bumpTex,
      bumpScale: 0.34,
      roughnessMap: roughTex,
      roughness: 0.96,
      side: THREE.DoubleSide,
    })
  );
  const ceiling = new THREE.Mesh(
    tg(createCaveVaultGeo(mapW + 6, mapD + 6, 32, 38, UNIFIED_CRYSTAL.x, UNIFIED_CRYSTAL.z)),
    ceilMat
  );
  group.add(ceiling);

  // ONE continuous organically curved limestone wall shell wrapping the entire cave!
  const continuousWalls = new THREE.Mesh(
    tg(buildContinuousCaveWallGeo(UNIFIED_CRYSTAL.x, UNIFIED_CRYSTAL.z)),
    wallMat
  );
  continuousWalls.receiveShadow = true;
  group.add(continuousWalls);

  // Hanging stalactites anchoring gently from the high ceiling (strictly above y = 4.6m, clear of cameras!)
  const dummy = new THREE.Object3D();
  const stalPts: Array<{ x: number; z: number; h: number; r: number }> = [];
  for (let r = 1; r < UNIFIED_ROWS - 1; r++) {
    for (let c = 1; c < UNIFIED_COLS - 1; c++) {
      if (!isWalkableTile(c, r)) continue;
      if ((c * 37 + r * 71) % 11 !== 0) continue;
      const p = gridToWorld(c, r);
      if (Math.hypot(p.x - UNIFIED_CRYSTAL.x, p.z - UNIFIED_CRYSTAL.z) < 4.2) continue;
      stalPts.push({
        x: p.x,
        z: p.z,
        h: 0.85 + ((c + r) % 3) * 0.3,
        r: 0.14 + ((c * r) % 3) * 0.04,
      });
    }
  }
  const stalInst = new THREE.InstancedMesh(tg(new THREE.ConeGeometry(1, 1, 7)), wetStoneMat, stalPts.length);
  stalPts.forEach((st, i) => {
    const roofY = vaultHeightAt(st.x, st.z, UNIFIED_CRYSTAL.x, UNIFIED_CRYSTAL.z);
    dummy.position.set(st.x, roofY + 0.08 - st.h * 0.5, st.z);
    dummy.rotation.set(Math.PI, i * 0.7, 0);
    dummy.scale.set(st.r, st.h, st.r);
    dummy.updateMatrix();
    stalInst.setMatrixAt(i, dummy.matrix);
  });
  stalInst.instanceMatrix.needsUpdate = true;
  group.add(stalInst);

  // Special floor tiles: shallow dark mineral pools & rough worn timber steps in NW
  const tilePoolGeo = tg(new THREE.CircleGeometry(UNIFIED_CELL * 0.56, 20));
  const stairStepGeo = tg(new THREE.BoxGeometry(UNIFIED_CELL * 0.88, 0.1, 0.38));
  for (let r = 0; r < UNIFIED_ROWS; r++) {
    for (let c = 0; c < UNIFIED_COLS; c++) {
      const k = UNIFIED_GRID[r][c];
      const p = gridToWorld(c, r);
      if (k === 'pool') {
        const pm = new THREE.Mesh(tilePoolGeo, poolMat);
        pm.rotation.x = -Math.PI / 2;
        pm.position.set(p.x, 0.025, p.z);
        group.add(pm);
      } else if (k === 'stairs') {
        for (let s = 0; s < 3; s++) {
          const plank = new THREE.Mesh(stairStepGeo, woodMat);
          plank.position.set(p.x, 0.04 + (s % 2) * 0.015, p.z - 0.5 + s * 0.5);
          group.add(plank);
        }
      }
    }
  }

  // Faint eerie mossy twilight seep at South Entry Tunnel
  const entryPos = gridToWorld(8.5, 27);
  const entryGlowMat = tm(
    new THREE.MeshBasicMaterial({ color: '#4f7a44', transparent: true, opacity: 0.22, side: THREE.DoubleSide })
  );
  const entryCurtain = new THREE.Mesh(tg(new THREE.PlaneGeometry(3.2, 4.4)), entryGlowMat);
  entryCurtain.position.set(entryPos.x, 2.2, entryPos.z + 0.55);
  group.add(entryCurtain);
  const entryLight = new THREE.PointLight('#4c7040', 0.55, 5.2, 2.0);
  entryLight.position.set(entryPos.x, 2.0, entryPos.z - 0.2);
  group.add(entryLight);

  // ---- 2) NW Sky-Crack Fissure (bright when sun shines, dark when a cloud passes!) ----
  const skyCrackGroup = new THREE.Group();
  skyCrackGroup.position.set(UNIFIED_SUN_SOURCE.x, UNIFIED_SUN_SOURCE.y, UNIFIED_SUN_SOURCE.z);
  skyCrackGroup.lookAt(initialMirrors[0].x, UNIFIED_BEAM_HEIGHT, initialMirrors[0].z);

  const crackPlaneMat = tm(new THREE.MeshBasicMaterial({ color: '#fff3d4', side: THREE.DoubleSide }));
  const crackPlane = new THREE.Mesh(tg(new THREE.PlaneGeometry(1.75, 0.58)), crackPlaneMat);
  crackPlane.rotation.z = 0.2;
  skyCrackGroup.add(crackPlane);

  const crackHaloMat = tm(
    new THREE.MeshBasicMaterial({
      map: glowSprite,
      color: '#ffdca2',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const crackHalo = new THREE.Mesh(tg(new THREE.PlaneGeometry(3.8, 2.4)), crackHaloMat);
  crackHalo.position.z = 0.08;
  skyCrackGroup.add(crackHalo);
  group.add(skyCrackGroup);

  const shrineLight = new THREE.PointLight('#447ba3', 0.85, 7.2, 1.9);
  shrineLight.position.set(UNIFIED_SUN_SOURCE.x - 0.4, 2.5, UNIFIED_SUN_SOURCE.z - 0.4);
  group.add(shrineLight);

  const shrineSunLight = new THREE.PointLight('#ffca74', 11.5, 14.5, 1.45);
  shrineSunLight.position.set(UNIFIED_SUN_SOURCE.x + 1.1, 3.8, UNIFIED_SUN_SOURCE.z);
  group.add(shrineSunLight);

  const shrineBasin = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.92, 1.12, 0.34, 16)), plinthStoneMat);
  shrineBasin.position.set(UNIFIED_SUN_SOURCE.x - 0.55, 0.17, UNIFIED_SUN_SOURCE.z - 0.55);
  group.add(shrineBasin);
  const shrineSigil = new THREE.Mesh(
    tg(new THREE.CircleGeometry(0.76, 24)),
    tm(
      new THREE.MeshBasicMaterial({
        map: sigilTex,
        color: '#6ec4eb',
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    )
  );
  shrineSigil.rotation.x = -Math.PI / 2;
  shrineSigil.position.set(UNIFIED_SUN_SOURCE.x - 0.55, 0.36, UNIFIED_SUN_SOURCE.z - 0.55);
  group.add(shrineSigil);

  // ---- 3) Grand Central Pit Arena «Чрево Дөө» (ZERO z-fighting!) & Overhead Crystal ----
  const pitGrp = new THREE.Group();
  pitGrp.position.set(UNIFIED_CRYSTAL.x, 0, UNIFIED_CRYSTAL.z);

  const pitDisk = new THREE.Mesh(tg(new THREE.CylinderGeometry(3.45, 3.65, 0.18, 32)), pitFloorMat);
  pitDisk.position.y = -0.02; // top face at y = +0.07m, strictly above base floor -0.04m!
  pitDisk.receiveShadow = true;
  pitGrp.add(pitDisk);

  const pitSigilMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#8f703d',
      map: sigilTex,
      emissive: new THREE.Color('#ffbd4a'),
      emissiveIntensity: 0.08,
      roughness: 0.42,
      metalness: 0.72,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const pitSigil = new THREE.Mesh(tg(new THREE.CircleGeometry(2.6, 32)), pitSigilMat);
  pitSigil.rotation.x = -Math.PI / 2;
  pitSigil.position.y = 0.11;
  pitGrp.add(pitSigil);

  // Smooth carved circular stone lip encircling the pit
  const pitRim = new THREE.Mesh(tg(new THREE.TorusGeometry(3.45, 0.22, 10, 36)), wetStoneMat);
  pitRim.rotation.x = Math.PI / 2;
  pitRim.scale.set(1, 1, 0.55);
  pitRim.position.y = 0.1;
  pitGrp.add(pitRim);

  // Suspended Overhead Crystal hanging from 4 iron chains inside the 8.6m high dome!
  const crystalY = UNIFIED_CRYSTAL.y;
  const crystalAssembly = new THREE.Group();
  crystalAssembly.position.y = crystalY;

  const crystalCoreMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#7cd0ee',
      emissive: new THREE.Color('#276a94'),
      emissiveIntensity: 0.65,
      roughness: 0.1,
      metalness: 0.3,
      transparent: true,
      opacity: 0.9,
    })
  );
  const crystalCore = new THREE.Mesh(tg(new THREE.OctahedronGeometry(0.76, 0)), crystalCoreMat);
  crystalCore.scale.set(0.84, 1.52, 0.84);
  crystalAssembly.add(crystalCore);

  const collarRing = new THREE.Mesh(tg(new THREE.TorusGeometry(0.82, 0.065, 10, 24)), bronzeDarkMat);
  collarRing.rotation.x = Math.PI / 2;
  crystalAssembly.add(collarRing);

  const shardGroup = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const shard = new THREE.Mesh(tg(new THREE.OctahedronGeometry(0.17, 0)), crystalCoreMat);
    shard.scale.set(0.62, 1.75, 0.62);
    shard.position.set(Math.cos(a) * 1.12, (i % 2 === 0 ? 0.18 : -0.18), Math.sin(a) * 1.12);
    shard.rotation.z = 0.25;
    shardGroup.add(shard);
  }
  crystalAssembly.add(shardGroup);
  pitGrp.add(crystalAssembly);

  const chainGeo = tg(new THREE.CylinderGeometry(0.032, 0.032, 3.8, 6));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const chain = new THREE.Mesh(chainGeo, ironMat);
    chain.position.set(Math.cos(a) * 1.15, crystalY + 1.8, Math.sin(a) * 1.15);
    chain.rotation.z = Math.cos(a) * 0.24;
    chain.rotation.x = -Math.sin(a) * 0.24;
    pitGrp.add(chain);
  }

  const crystalLight = new THREE.PointLight('#4ca8d6', 3.6, 16, 1.55);
  crystalLight.position.set(0, crystalY, 0);
  pitGrp.add(crystalLight);

  const pitBlastLight = new THREE.PointLight('#d6f6ff', 0, 16, 1.3);
  pitBlastLight.position.set(0, 1.4, 0);
  pitGrp.add(pitBlastLight);

  const petrifyRingMat = tm(
    new THREE.MeshBasicMaterial({
      color: '#ccf6ff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
  );
  const petrifyRing = new THREE.Mesh(tg(new THREE.RingGeometry(0.35, 2.7, 32)), petrifyRingMat);
  petrifyRing.rotation.x = -Math.PI / 2;
  petrifyRing.position.y = 0.16;
  pitGrp.add(petrifyRing);

  group.add(pitGrp);

  // ---- 4) Smooth Tapered Cave Columns (Single sculpted mesh each, no stacked blobs) ----
  const colGeo = tg(new THREE.CylinderGeometry(0.75, 1.0, 6.6, 16, 8));
  {
    const cpos = colGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cpos.count; i++) {
      const x = cpos.getX(i);
      const y = cpos.getY(i);
      const z = cpos.getZ(i);
      const ny = (y + 3.3) / 6.6;
      // Smooth hourglass limestone stalactite-stalagmite column curve
      const waist = 0.68 + Math.pow(Math.abs(ny - 0.5) * 2, 1.7) * 0.62;
      cpos.setX(i, x * waist);
      cpos.setZ(i, z * waist);
    }
    colGeo.computeVertexNormals();
  }
  for (const p of UNIFIED_PILLARS) {
    const col = new THREE.Mesh(colGeo, wetStoneMat);
    col.scale.set(p.radius / 0.68, 1.0, p.radius / 0.68);
    col.position.set(p.x, 3.25, p.z);
    group.add(col);
  }

  // ---- 5) Sparse Horror Cave Landmarks ----
  const emberLights: Array<{ light: THREE.PointLight; base: number; phase: number }> = [];
  const emberFlames: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  const emberMat = tm(new THREE.MeshBasicMaterial({ color: '#d96926', transparent: true, opacity: 0.78 }));

  let emberCount = 0;
  UNIFIED_PROPS.forEach((pr, idx) => {
    const pg = new THREE.Group();
    pg.position.set(pr.x, 0, pr.z);
    pg.rotation.y = pr.rotY ?? 0;

    if (pr.kind === 'campfire') {
      for (let i = 0; i < 4; i++) {
        const stone = new THREE.Mesh(tg(new THREE.SphereGeometry(0.18, 8, 6)), wetStoneMat);
        stone.scale.set(1.2, 0.65, 1.0);
        stone.position.set(Math.cos((i / 4) * Math.PI * 2) * 0.42, 0.06, Math.sin((i / 4) * Math.PI * 2) * 0.42);
        pg.add(stone);
      }
      const flame = new THREE.Mesh(tg(new THREE.ConeGeometry(0.18, 0.36, 6)), emberMat);
      flame.position.y = 0.18;
      pg.add(flame);
      emberFlames.push({ mesh: flame, phase: idx * 2.1 });
      const l = new THREE.PointLight('#b84d18', 0.9, 4.4, 2.1);
      l.position.set(pr.x, 0.7, pr.z);
      group.add(l);
      emberLights.push({ light: l, base: 0.9, phase: idx * 2.1 });
      group.add(pg);
    } else if (pr.kind === 'brazier' && emberCount < 3 && (idx === 7 || idx === 11 || idx === 3)) {
      emberCount++;
      const stand = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.14, 0.22, 0.85, 8)), ironMat);
      stand.position.y = 0.42;
      pg.add(stand);
      const bowl = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.28, 0.15, 0.16, 8)), ironMat);
      bowl.position.y = 0.88;
      pg.add(bowl);
      const flame = new THREE.Mesh(tg(new THREE.ConeGeometry(0.12, 0.24, 6)), emberMat);
      flame.position.y = 1.04;
      pg.add(flame);
      emberFlames.push({ mesh: flame, phase: idx * 1.7 });
      const l = new THREE.PointLight('#a84d1a', 0.65, 3.8, 2.2);
      l.position.set(pr.x, 1.25, pr.z);
      group.add(l);
      emberLights.push({ light: l, base: 0.65, phase: idx * 1.7 });
      group.add(pg);
    } else if (pr.kind === 'cage') {
      const base = new THREE.Mesh(tg(new THREE.BoxGeometry(1.12, 0.09, 1.12)), ironMat);
      base.position.y = 0.05;
      pg.add(base);
      const top = new THREE.Mesh(tg(new THREE.BoxGeometry(1.12, 0.09, 1.12)), ironMat);
      top.position.y = 1.68;
      pg.add(top);
      for (const sx of [-0.5, 0, 0.5]) {
        for (const sz of [-0.5, 0.5]) {
          const bar = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.024, 0.024, 1.65, 6)), ironMat);
          bar.position.set(sx, 0.86, sz);
          pg.add(bar);
        }
      }
      group.add(pg);
    } else if (pr.kind === 'slab') {
      const slab = new THREE.Mesh(tg(new THREE.BoxGeometry(1.65, 0.26, 0.62)), plinthStoneMat);
      slab.position.y = 0.13;
      pg.add(slab);
      for (let b = 0; b < 3; b++) {
        const bone = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.025, 0.032, 0.38, 5)), boneMat);
        bone.rotation.z = Math.PI * 0.5;
        bone.rotation.y = b * 1.1;
        bone.position.set((b - 1) * 0.28, 0.03, 0.45 + b * 0.08);
        pg.add(bone);
      }
      group.add(pg);
    }
  });

  // ---- 6) Composite 8-Part Ancient Bronze Mirrors (5 mirrors!) ----
  const mirrorRigs: MirrorRig[] = [];
  for (const m of initialMirrors) {
    const root = new THREE.Group();
    root.position.set(m.x, 0, m.z);

    const sh = new THREE.Mesh(tg(new THREE.PlaneGeometry(1.68, 1.68)), contactShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.02;
    root.add(sh);

    const plinthLow = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.56, 0.64, 0.28, 12)), plinthStoneMat);
    plinthLow.position.y = 0.14;
    root.add(plinthLow);

    const plinthMid = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.4, 0.48, 0.58, 12)), plinthStoneMat);
    plinthMid.position.y = 0.57;
    root.add(plinthMid);

    const turntable = new THREE.Group();
    turntable.position.y = 0.86;
    turntable.rotation.y = m.yaw;

    const collar = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.35, 0.37, 0.12, 16)), bronzeDarkMat);
    collar.position.y = 0.06;
    turntable.add(collar);

    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(tg(new THREE.BoxGeometry(0.08, 0.86, 0.1)), bronzeDarkMat);
      arm.position.set(sx * (UNIFIED_MIRROR_RADIUS + 0.04), 0.52, 0);
      turntable.add(arm);

      const handle = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 8)), bronzeBrightMat);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(sx * (UNIFIED_MIRROR_RADIUS + 0.05), 0.55, -0.19);
      turntable.add(handle);
    }

    const rimHighlightMat = tm(
      new THREE.MeshStandardMaterial({
        color: '#c9934c',
        emissive: new THREE.Color('#c88228'),
        emissiveIntensity: 0.05,
        roughness: 0.28,
        metalness: 0.9,
      })
    );
    const frameRing = new THREE.Mesh(
      tg(new THREE.TorusGeometry(UNIFIED_MIRROR_RADIUS, 0.06, 12, 32)),
      rimHighlightMat
    );
    frameRing.position.y = UNIFIED_BEAM_HEIGHT - 0.86;
    turntable.add(frameRing);

    const faceMat = tm(
      new THREE.MeshStandardMaterial({
        color: '#ffdca0',
        emissive: new THREE.Color('#ffb54a'),
        emissiveIntensity: 0.1,
        roughness: 0.1,
        metalness: 0.96,
      })
    );
    const frontFace = new THREE.Mesh(tg(new THREE.CircleGeometry(UNIFIED_MIRROR_RADIUS - 0.02, 28)), faceMat);
    frontFace.position.set(0, UNIFIED_BEAM_HEIGHT - 0.86, 0.032);
    turntable.add(frontFace);

    const backFace = new THREE.Mesh(tg(new THREE.CircleGeometry(UNIFIED_MIRROR_RADIUS - 0.02, 24)), bronzeDarkMat);
    backFace.rotation.y = Math.PI;
    backFace.position.set(0, UNIFIED_BEAM_HEIGHT - 0.86, -0.032);
    turntable.add(backFace);

    const crest = new THREE.Mesh(tg(new THREE.ConeGeometry(0.068, 0.15, 6)), bronzeBrightMat);
    crest.position.set(0, UNIFIED_BEAM_HEIGHT - 0.86 + UNIFIED_MIRROR_RADIUS + 0.09, 0.01);
    turntable.add(crest);

    root.add(turntable);
    group.add(root);
    mirrorRigs.push({ id: m.id, turntable, faceMat, rimHighlightMat });
  }

  // ---- 7) Volumetric Sunbeam Pool (ROCK-STEADY constant sunlight — zero wobble!) ----
  const maxSlots = 10;
  const beamSlots: BeamVisualSlot[] = [];
  const coreGeo = tg(new THREE.CylinderGeometry(0.06, 0.06, 1, 10, 1, true));
  const glowGeo = tg(new THREE.CylinderGeometry(0.24, 0.24, 1, 12, 1, true));
  const spotGeo = tg(new THREE.PlaneGeometry(1.15, 1.15));

  for (let i = 0; i < maxSlots; i++) {
    const coreMat = tm(
      new THREE.MeshBasicMaterial({
        color: '#fff6dc',
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const glowMat = tm(
      new THREE.MeshBasicMaterial({
        color: '#ffba56',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.visible = false;
    group.add(coreMesh);

    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    glowMesh.visible = false;
    group.add(glowMesh);

    const flareLight = new THREE.PointLight('#ffcc78', 0, 11.5, 1.55);
    group.add(flareLight);

    const spotMat = tm(
      new THREE.MeshBasicMaterial({
        map: glowSprite,
        color: '#ffe29c',
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    const spotDisc = new THREE.Mesh(spotGeo, spotMat);
    spotDisc.visible = false;
    group.add(spotDisc);

    beamSlots.push({ coreMesh, glowMesh, coreMat, glowMat, flareLight, spotDisc, spotMat });
  }

  // Subtle floating dust motes strictly inside the steady beam shafts
  const dustCount = 160;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeeds = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustSeeds[i] = i * 0.73;
  }
  const dustGeo = tg(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    tm(
      new THREE.PointsMaterial({
        map: glowSprite,
        color: '#ffe6ab',
        size: 0.13,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );
  dustPoints.frustumCulled = false;
  group.add(dustPoints);

  // Shared procedural horror texture: bloodshot pale-amber predator eye with crimson veins & slit pupil
  const eyeCanvas = document.createElement('canvas');
  eyeCanvas.width = 512;
  eyeCanvas.height = 256;
  const ectx = eyeCanvas.getContext('2d')!;
  ectx.fillStyle = '#090302';
  ectx.fillRect(0, 0, 512, 256);
  const sclGrad = ectx.createRadialGradient(256, 128, 16, 256, 128, 228);
  sclGrad.addColorStop(0, '#f7e6c4');
  sclGrad.addColorStop(0.55, '#cbb189');
  sclGrad.addColorStop(0.84, '#6b2a1d');
  sclGrad.addColorStop(1, '#120403');
  ectx.fillStyle = sclGrad;
  ectx.fillRect(0, 0, 512, 256);
  // Branching bloodshot veins creeping inward from the sockets
  ectx.save();
  for (let i = 0; i < 42; i++) {
    const ang = (i / 42) * Math.PI * 2 + Math.sin(i * 3.1) * 0.08;
    const startR = 235;
    const endR = 86 + (i % 5) * 14;
    ectx.strokeStyle = i % 3 === 0 ? 'rgba(138, 14, 14, 0.72)' : 'rgba(96, 18, 14, 0.45)';
    ectx.lineWidth = i % 4 === 0 ? 2.8 : 1.5;
    ectx.beginPath();
    ectx.moveTo(256 + Math.cos(ang) * startR, 128 + Math.sin(ang) * startR * 0.56);
    const midR = (startR + endR) * 0.5;
    const jitter = Math.sin(i * 7.7) * 0.14;
    ectx.quadraticCurveTo(
      256 + Math.cos(ang + jitter) * midR,
      128 + Math.sin(ang + jitter) * midR * 0.56,
      256 + Math.cos(ang - jitter * 0.5) * endR,
      128 + Math.sin(ang - jitter * 0.5) * endR * 0.56
    );
    ectx.stroke();
  }
  ectx.restore();
  // Fiery jaundiced amber iris with dark radial limbal ring
  const irisGrad = ectx.createRadialGradient(256, 128, 12, 256, 128, 72);
  irisGrad.addColorStop(0, '#ffca54');
  irisGrad.addColorStop(0.5, '#c96f1e');
  irisGrad.addColorStop(0.84, '#591d08');
  irisGrad.addColorStop(1, '#140602');
  ectx.fillStyle = irisGrad;
  ectx.beginPath();
  ectx.ellipse(256, 128, 70, 68, 0, 0, Math.PI * 2);
  ectx.fill();
  ectx.strokeStyle = 'rgba(255, 224, 148, 0.35)';
  ectx.lineWidth = 1.4;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ectx.beginPath();
    ectx.moveTo(256 + Math.cos(a) * 18, 128 + Math.sin(a) * 18);
    ectx.lineTo(256 + Math.cos(a) * 62, 128 + Math.sin(a) * 62);
    ectx.stroke();
  }
  // Sharp vertical predator slit pupil
  ectx.fillStyle = '#030101';
  ectx.beginPath();
  ectx.ellipse(256, 128, 14, 58, 0, 0, Math.PI * 2);
  ectx.fill();
  // Cold wet specular highlight dot
  ectx.fillStyle = 'rgba(255,244,218,0.8)';
  ectx.beginPath();
  ectx.ellipse(234, 102, 10, 6, -0.45, 0, Math.PI * 2);
  ectx.fill();
  const bloodEyeTex = tt(new THREE.CanvasTexture(eyeCanvas));
  bloodEyeTex.colorSpace = THREE.SRGBColorSpace;

  // ---- 8) Blind One-Eyed Cave Giant Döö (3.55m hunched clawed stone predator) ----
  const dooRoot = new THREE.Group();
  const dooSkinBase = new THREE.Color('#221d1a');
  const dooSkinStone = new THREE.Color('#77736e');
  const dooSkinMat = tm(
    new THREE.MeshStandardMaterial({
      color: dooSkinBase.clone(),
      map: wallTex,
      bumpMap: bumpTex,
      bumpScale: 0.65,
      roughness: 0.88,
      metalness: 0.09,
    })
  );
  const dooBoneMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#5a5046',
      roughness: 0.82,
      metalness: 0.06,
    })
  );
  const dooRagMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#1b130f',
      roughness: 0.98,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const dooEyeMat = tm(
    new THREE.MeshBasicMaterial({
      map: bloodEyeTex,
      color: '#ffb870',
    })
  );
  const dooPupilMat = tm(new THREE.MeshBasicMaterial({ color: '#050101' }));

  const dooBodyPivot = new THREE.Group();
  dooRoot.add(dooBodyPivot);

  // Heavy digitigrade-bent stone legs
  const dooLegGeo = tg(new THREE.CylinderGeometry(0.21, 0.28, 1.32, 9));
  const dooLeftLeg = new THREE.Mesh(dooLegGeo, dooSkinMat);
  dooLeftLeg.position.set(-0.36, 0.64, -0.04);
  dooLeftLeg.rotation.z = 0.05;
  dooBodyPivot.add(dooLeftLeg);
  const dooRightLeg = new THREE.Mesh(dooLegGeo, dooSkinMat);
  dooRightLeg.position.set(0.36, 0.64, -0.04);
  dooRightLeg.rotation.z = -0.05;
  dooBodyPivot.add(dooRightLeg);

  // Tattered ragged loin strips hanging unevenly from waist
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const strip = new THREE.Mesh(
      tg(new THREE.PlaneGeometry(0.34, 0.62 + (i % 2) * 0.24)),
      dooRagMat
    );
    strip.position.set(Math.sin(ang) * 0.56, 1.06, Math.cos(ang) * 0.44);
    strip.rotation.y = ang;
    strip.rotation.x = 0.14;
    dooBodyPivot.add(strip);
  }

  // Gaunt hunched torso with exposed stone rib ridges & jagged spine crest
  const dooTorso = new THREE.Mesh(tg(new THREE.DodecahedronGeometry(0.72, 1)), dooSkinMat);
  dooTorso.scale.set(1.16, 1.42, 0.88);
  dooTorso.position.set(0, 1.88, 0.14);
  dooTorso.rotation.x = 0.24;
  dooBodyPivot.add(dooTorso);

  const dooRibGeo = tg(new THREE.TorusGeometry(0.56, 0.055, 6, 14, Math.PI * 1.15));
  for (let r = 0; r < 3; r++) {
    const rib = new THREE.Mesh(dooRibGeo, dooBoneMat);
    rib.position.set(0, 1.62 + r * 0.24, 0.26 + r * 0.06);
    rib.rotation.x = Math.PI * 0.48 + 0.18;
    rib.rotation.z = -Math.PI * 0.075;
    dooBodyPivot.add(rib);
  }

  const dooSpineGeo = tg(new THREE.ConeGeometry(0.14, 0.48, 5));
  for (let s = 0; s < 4; s++) {
    const spike = new THREE.Mesh(dooSpineGeo, dooBoneMat);
    spike.position.set(0, 1.7 + s * 0.31, -0.44 + s * 0.06);
    spike.rotation.x = -1.15;
    dooBodyPivot.add(spike);
  }

  // Craggy boulder-shouldered hump frame
  for (const sx of [-1, 1]) {
    const hump = new THREE.Mesh(tg(new THREE.DodecahedronGeometry(0.52, 1)), dooSkinMat);
    hump.scale.set(1.22, 0.92, 0.98);
    hump.position.set(sx * 0.78, 2.48, 0.12);
    hump.rotation.z = -sx * 0.28;
    dooBodyPivot.add(hump);
  }

  // Towering gaunt skull with deep shadowed socket, jagged jaw & glaring bloodshot eye
  const dooHead = new THREE.Group();
  dooHead.position.set(0, 2.74, 0.56);
  const dooSkull = new THREE.Mesh(tg(new THREE.DodecahedronGeometry(0.5, 1)), dooSkinMat);
  dooSkull.scale.set(0.96, 1.24, 1.06);
  dooHead.add(dooSkull);
  // Craggy overhanging brow arch
  const dooBrow = new THREE.Mesh(tg(new THREE.DodecahedronGeometry(0.42, 0)), dooSkinMat);
  dooBrow.scale.set(1.38, 0.38, 0.85);
  dooBrow.position.set(0, 0.24, 0.36);
  dooBrow.rotation.x = 0.22;
  dooHead.add(dooBrow);
  // Deep dark hollowed eye cavity
  const dooSocket = new THREE.Mesh(
    tg(new THREE.SphereGeometry(0.24, 10, 10)),
    tm(new THREE.MeshBasicMaterial({ color: '#060202' }))
  );
  dooSocket.scale.set(1.48, 0.82, 0.55);
  dooSocket.position.set(0, 0.04, 0.38);
  dooHead.add(dooSocket);
  // Bloodshot wet glowing eyeball facing forward (+Z)
  const dooEye = new THREE.Mesh(tg(new THREE.CircleGeometry(0.22, 20)), dooEyeMat);
  dooEye.scale.set(1.38, 0.78, 1);
  dooEye.position.set(0, 0.04, 0.52);
  dooHead.add(dooEye);
  // Subtle jagged dark upper slit shadow for predatory squint
  const dooPupil = new THREE.Mesh(tg(new THREE.PlaneGeometry(0.055, 0.19)), dooPupilMat);
  dooPupil.position.set(0, 0.04, 0.53);
  dooHead.add(dooPupil);
  // Gaping dark cavernous jaw hanging low under cheekbones
  const dooJaw = new THREE.Mesh(
    tg(new THREE.BoxGeometry(0.38, 0.22, 0.3)),
    tm(new THREE.MeshBasicMaterial({ color: '#050202' }))
  );
  dooJaw.position.set(0, -0.34, 0.34);
  dooHead.add(dooJaw);
  for (let t = -2; t <= 2; t++) {
    const tooth = new THREE.Mesh(tg(new THREE.ConeGeometry(0.026, 0.11, 5)), dooBoneMat);
    tooth.position.set(t * 0.075, -0.25, 0.45);
    tooth.rotation.x = Math.PI;
    dooHead.add(tooth);
  }
  const dooEyeGlow = new THREE.PointLight('#ff5e28', 2.6, 6.2, 1.85);
  dooEyeGlow.position.set(0, 0.04, 0.78);
  dooHead.add(dooEyeGlow);
  dooBodyPivot.add(dooHead);

  // Elongated gnarled knuckle-dragging arms ending in splayed clawed talons
  const dooArmGeo = tg(new THREE.CylinderGeometry(0.15, 0.21, 1.9, 9));
  const dooClawGeo = tg(new THREE.ConeGeometry(0.055, 0.52, 5));
  const buildClawedHand = (): THREE.Group => {
    const hand = new THREE.Group();
    const palm = new THREE.Mesh(tg(new THREE.DodecahedronGeometry(0.24, 0)), dooSkinMat);
    palm.scale.set(1.15, 0.85, 0.9);
    hand.add(palm);
    for (let f = -1.5; f <= 1.5; f += 1) {
      const claw = new THREE.Mesh(dooClawGeo, dooBoneMat);
      claw.position.set(f * 0.11, -0.34, 0.16 - Math.abs(f) * 0.04);
      claw.rotation.x = Math.PI - 0.38;
      claw.rotation.z = f * 0.14;
      hand.add(claw);
    }
    return hand;
  };

  const dooLeftArm = new THREE.Group();
  dooLeftArm.position.set(-0.96, 2.46, 0.22);
  const dooLArmMesh = new THREE.Mesh(dooArmGeo, dooSkinMat);
  dooLArmMesh.position.y = -0.88;
  dooLeftArm.add(dooLArmMesh);
  const dooLHand = buildClawedHand();
  dooLHand.position.y = -1.82;
  dooLeftArm.add(dooLHand);
  dooBodyPivot.add(dooLeftArm);

  const dooRightArm = new THREE.Group();
  dooRightArm.position.set(0.96, 2.46, 0.22);
  const dooRArmMesh = new THREE.Mesh(dooArmGeo, dooSkinMat);
  dooRArmMesh.position.y = -0.88;
  dooRightArm.add(dooRArmMesh);
  const dooRHand = buildClawedHand();
  dooRHand.position.y = -1.82;
  dooRightArm.add(dooRHand);
  dooBodyPivot.add(dooRightArm);

  group.add(dooRoot);

  // ---- 9) Thrown Distraction Rocks Pool ----
  const maxRocks = 10;
  const rockGeo = tg(new THREE.DodecahedronGeometry(0.12, 0));
  const rockMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < maxRocks; i++) {
    const rm = new THREE.Mesh(rockGeo, wetStoneMat);
    rm.visible = false;
    group.add(rm);
    rockMeshes.push(rm);
  }

  // ---- 10) Visceral Horror Scare Visuals ----
  // (a) Grounded multi-lobe stone mound seated on floor (y=0) that heaves like giant lungs
  const breathingRock = new THREE.Group();
  const breathLobes: ReadonlyArray<[number, number, number, number, number, number]> = [
    [0, 0.36, 0, 1.05, 0.54, 0.92],
    [-0.46, 0.24, 0.28, 0.68, 0.42, 0.62],
    [0.48, 0.28, -0.22, 0.72, 0.46, 0.64],
  ];
  for (const [bx, by, bz, sx, sy, sz] of breathLobes) {
    const lobe = new THREE.Mesh(tg(new THREE.DodecahedronGeometry(0.75, 2)), wetStoneMat);
    lobe.position.set(bx, by, bz);
    lobe.scale.set(sx, sy, sz);
    breathingRock.add(lobe);
  }
  const breathFissure = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(1.15, 0.14)),
    tm(new THREE.MeshBasicMaterial({ color: '#050302', side: THREE.DoubleSide }))
  );
  breathFissure.position.set(0, 0.68, 0.42);
  breathFissure.rotation.x = -0.78;
  breathingRock.add(breathFissure);
  breathingRock.visible = false;
  group.add(breathingRock);

  // (b) 512x512 chiaroscuro stone relief visage emerging violently inside the sunbeam on rock wall
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 512;
  faceCanvas.height = 512;
  const fctx = faceCanvas.getContext('2d')!;
  fctx.clearRect(0, 0, 512, 512);
  // Darkened stone mask blending organically into bare limestone
  const fGrad = fctx.createRadialGradient(256, 240, 22, 256, 246, 244);
  fGrad.addColorStop(0, 'rgba(205, 186, 152, 0.9)');
  fGrad.addColorStop(0.36, 'rgba(98, 84, 68, 0.78)');
  fGrad.addColorStop(0.72, 'rgba(26, 20, 16, 0.62)');
  fGrad.addColorStop(1, 'rgba(6, 4, 3, 0)');
  fctx.fillStyle = fGrad;
  fctx.fillRect(0, 0, 512, 512);
  // Heavy angular shadowed cheekbones & gaunt nose ridge
  fctx.fillStyle = 'rgba(8, 5, 4, 0.88)';
  fctx.beginPath();
  fctx.ellipse(158, 286, 54, 88, 0.34, 0, Math.PI * 2);
  fctx.ellipse(354, 286, 54, 88, -0.34, 0, Math.PI * 2);
  fctx.fill();
  // Cracked weeping rock fissures down cheeks
  fctx.strokeStyle = 'rgba(4, 2, 2, 0.92)';
  fctx.lineWidth = 4.5;
  for (const [x0, y0, x1, y1, x2, y2] of [
    [194, 210, 182, 290, 165, 370],
    [318, 210, 332, 295, 355, 382],
    [256, 58, 244, 118, 258, 162],
    [256, 224, 266, 274, 250, 302],
  ]) {
    fctx.beginPath();
    fctx.moveTo(x0, y0);
    fctx.quadraticCurveTo(x1, y1, x2, y2);
    fctx.stroke();
  }
  // Single hollowed cavernous eye socket with glaring pale bloodshot eye deep inside
  fctx.fillStyle = 'rgba(4, 2, 2, 0.96)';
  fctx.beginPath();
  fctx.ellipse(256, 178, 108, 48, 0, 0, Math.PI * 2);
  fctx.fill();
  const faceEye = fctx.createRadialGradient(256, 180, 6, 256, 180, 48);
  faceEye.addColorStop(0, '#fff2cf');
  faceEye.addColorStop(0.55, '#c4833d');
  faceEye.addColorStop(0.9, '#4f150c');
  faceEye.addColorStop(1, '#080202');
  fctx.fillStyle = faceEye;
  fctx.beginPath();
  fctx.ellipse(256, 180, 52, 24, 0, 0, Math.PI * 2);
  fctx.fill();
  fctx.fillStyle = '#040101';
  fctx.beginPath();
  fctx.ellipse(256, 180, 9, 23, 0, 0, Math.PI * 2);
  fctx.fill();
  // Deep vertical screaming cavern mouth with jagged stone teeth shadows
  fctx.fillStyle = 'rgba(3, 1, 1, 0.98)';
  fctx.beginPath();
  fctx.ellipse(256, 366, 68, 92, 0, 0, Math.PI * 2);
  fctx.fill();
  fctx.fillStyle = 'rgba(138, 122, 98, 0.55)';
  for (let i = -3; i <= 3; i++) {
    fctx.fillRect(256 + i * 16 - 4, 286 + Math.abs(i) * 4, 8, 22);
    fctx.fillRect(256 + i * 16 - 4, 424 - Math.abs(i) * 4, 8, 20);
  }
  // Subtle chiaroscuro highlight rim on upper brow
  fctx.strokeStyle = 'rgba(248, 230, 188, 0.36)';
  fctx.lineWidth = 6;
  fctx.beginPath();
  fctx.arc(256, 208, 114, Math.PI * 1.18, Math.PI * 1.82);
  fctx.stroke();

  const faceTex = tt(new THREE.CanvasTexture(faceCanvas));
  faceTex.colorSpace = THREE.SRGBColorSpace;
  const beamFaceMat = tm(
    new THREE.MeshBasicMaterial({
      map: faceTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const beamFaceMesh = new THREE.Mesh(tg(new THREE.PlaneGeometry(2.65, 2.85)), beamFaceMat);
  beamFaceMesh.visible = false;
  group.add(beamFaceMesh);

  // (c) Massive bloodshot eye framed behind jagged sliding eyelids emerging out of pitch blackness
  const darkEyeGroup = new THREE.Group();
  const darkEyeOuterMat = tm(
    new THREE.MeshBasicMaterial({
      map: bloodEyeTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const darkEyeSclera = new THREE.Mesh(tg(new THREE.CircleGeometry(0.68, 28)), darkEyeOuterMat);
  darkEyeSclera.scale.set(1.52, 0.78, 1);
  darkEyeGroup.add(darkEyeSclera);

  const darkEyePupilMat = tm(
    new THREE.MeshBasicMaterial({
      color: '#030101',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const darkEyePupil = new THREE.Mesh(tg(new THREE.PlaneGeometry(0.11, 0.56)), darkEyePupilMat);
  darkEyePupil.position.z = 0.03;
  darkEyeGroup.add(darkEyePupil);

  const darkLidMat = tm(
    new THREE.MeshBasicMaterial({
      color: '#010102',
      side: THREE.DoubleSide,
    })
  );
  const darkLidUpper = new THREE.Mesh(tg(new THREE.PlaneGeometry(2.4, 0.9)), darkLidMat);
  darkLidUpper.position.set(0, 0.42, 0.06);
  darkEyeGroup.add(darkLidUpper);
  const darkLidLower = new THREE.Mesh(tg(new THREE.PlaneGeometry(2.4, 0.9)), darkLidMat);
  darkLidLower.position.set(0, -0.42, 0.06);
  darkEyeGroup.add(darkLidLower);

  // Single permanent PointLight kept always visible at root so NUM_POINT_LIGHTS never changes
  // (avoids synchronous WebGL shader recompilation stutter when dark_eye or neat_rock_pile appears!)
  const scareLight = new THREE.PointLight('#ff6e2a', 0, 5.2, 2.0);
  scareLight.position.set(0, -10, 0);
  group.add(scareLight);

  darkEyeGroup.visible = false;
  group.add(darkEyeGroup);

  // (d) Eerie neat cairn of pale wet bone-white limestone stacked beside player's feet
  const bonePileMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#ded7c8',
      roughness: 0.36,
      metalness: 0.05,
    })
  );
  const neatPileGroup = new THREE.Group();
  const pileCoords: ReadonlyArray<[number, number, number, number]> = [
    [-0.14, 0.08, -0.06, 0.95],
    [0.14, 0.08, -0.05, 0.92],
    [0.0, 0.08, 0.14, 0.9],
    [-0.07, 0.22, 0.02, 0.78],
    [0.08, 0.22, 0.01, 0.74],
    [0.0, 0.36, 0.02, 0.64],
  ];
  for (const [px, py, pz, sc] of pileCoords) {
    const st = new THREE.Mesh(rockGeo, bonePileMat);
    st.position.set(px, py, pz);
    st.scale.setScalar(sc);
    neatPileGroup.add(st);
  }
  neatPileGroup.visible = false;
  group.add(neatPileGroup);

  const _p1 = new THREE.Vector3();
  const _p2 = new THREE.Vector3();
  const _mid = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _q = new THREE.Quaternion();

  const syncMirrors = (mirrors: ReadonlyArray<MirrorConfig>, activeMirrorId: string | null) => {
    for (const m of mirrors) {
      const rig = mirrorRigs.find((r) => r.id === m.id);
      if (!rig) continue;
      rig.turntable.rotation.y = m.yaw;
      rig.rimHighlightMat.emissiveIntensity = m.id === activeMirrorId ? 0.62 : 0.05;
    }
  };

  const syncBeams = (
    segments: ReadonlyArray<BeamSegmentResult>,
    elapsed: number,
    crystalHit: boolean,
    sunStrength: number
  ) => {
    const sun = Math.max(0, Math.min(1, sunStrength));
    const litMirrors = new Set<string>();
    if (sun > 0.04) {
      for (const s of segments) {
        if (s.hitKind === 'mirror' && s.hitId) litMirrors.add(s.hitId);
      }
    }
    for (const rig of mirrorRigs) {
      rig.faceMat.emissiveIntensity = litMirrors.has(rig.id) ? 1.35 * sun : 0.04;
    }

    // Fade sky-crack fissure & sunlight wash smoothly when a cloud covers the sun
    crackPlaneMat.color.setRGB(0.1 + 0.9 * sun, 0.1 + 0.86 * sun, 0.12 + 0.72 * sun);
    crackHaloMat.opacity = 0.52 * sun;
    shrineSunLight.intensity = 11.5 * sun;
    shrineLight.intensity = 0.25 + 0.65 * sun;

    for (let i = 0; i < maxSlots; i++) {
      const slot = beamSlots[i];
      const seg = segments[i];
      if (!seg || sun < 0.02) {
        slot.coreMesh.visible = false;
        slot.glowMesh.visible = false;
        slot.spotDisc.visible = false;
        slot.flareLight.intensity = 0;
        continue;
      }

      const isPetrify = seg.hitKind === 'pit_petrify';
      _p1.set(seg.fromX, seg.fromY, seg.fromZ);
      _p2.set(seg.toX, seg.toY, seg.toZ);
      _mid.copy(_p1).add(_p2).multiplyScalar(0.5);
      _dir.copy(_p2).sub(_p1);
      const len = Math.max(0.05, _dir.length());
      _dir.divideScalar(len);
      _q.setFromUnitVectors(_up, _dir);

      slot.coreMat.color.set(isPetrify ? '#f0fdff' : '#fff6dc');
      slot.coreMat.opacity = 0.92 * sun;
      slot.glowMat.color.set(isPetrify ? '#7ce4ff' : '#ffba56');
      slot.glowMat.opacity = (isPetrify ? 0.44 : 0.28) * sun;

      slot.coreMesh.visible = true;
      slot.coreMesh.position.copy(_mid);
      slot.coreMesh.quaternion.copy(_q);
      slot.coreMesh.scale.set(isPetrify ? 2.6 : 1, len, isPetrify ? 2.6 : 1);

      slot.glowMesh.visible = true;
      slot.glowMesh.position.copy(_mid);
      slot.glowMesh.quaternion.copy(_q);
      slot.glowMesh.scale.set(isPetrify ? 3.5 : 1.0, len, isPetrify ? 3.5 : 1.0);

      slot.flareLight.position.set(
        seg.toX + seg.normalX * 0.35,
        Math.max(0.55, seg.toY),
        seg.toZ + seg.normalZ * 0.35
      );
      slot.flareLight.color.set(isPetrify ? '#b8f2ff' : '#ffcc78');
      slot.flareLight.intensity =
        (isPetrify ? 28.0 : seg.hitKind === 'crystal' && crystalHit ? 18.0 : 9.5) * sun;

      slot.spotDisc.visible = seg.hitKind !== 'none' && !isPetrify;
      slot.spotDisc.position.set(
        seg.toX + seg.normalX * 0.06,
        seg.toY,
        seg.toZ + seg.normalZ * 0.06
      );
      slot.spotDisc.lookAt(
        seg.toX + seg.normalX * 1.5,
        seg.toY,
        seg.toZ + seg.normalZ * 1.5
      );
      slot.spotDisc.scale.setScalar(seg.hitKind === 'crystal' ? 2.0 : seg.hitKind === 'mirror' ? 1.08 : 1.25);
      slot.spotMat.opacity = (seg.hitKind === 'crystal' ? 0.96 : 0.82) * sun;
    }

    dustPoints.visible = sun > 0.04;
    const attr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
    if (segments.length > 0 && sun > 0.04) {
      for (let i = 0; i < dustCount; i++) {
        const seg = segments[i % segments.length];
        const t = ((dustSeeds[i] * 0.19 + elapsed * 0.04) % 1 + 1) % 1;
        const wob = seg.hitKind === 'pit_petrify' ? 0.8 : 0.28;
        attr.setXYZ(
          i,
          THREE.MathUtils.lerp(seg.fromX, seg.toX, t) + Math.sin(dustSeeds[i] * 3.1) * wob,
          THREE.MathUtils.lerp(seg.fromY, seg.toY, t) + Math.cos(dustSeeds[i] * 2.4) * 0.24,
          THREE.MathUtils.lerp(seg.fromZ, seg.toZ, t) + Math.sin(dustSeeds[i] * 1.7) * wob
        );
      }
      attr.needsUpdate = true;
    }
  };

  const syncCrystalState = (charge: number, petrified: boolean, elapsed: number, sunStrength: number) => {
    const sun = Math.max(0, Math.min(1, sunStrength));
    const rotSpeed = 0.2 + charge * 2.8 * sun + (petrified ? 1.4 : 0);
    crystalCore.rotation.y = elapsed * rotSpeed;
    shardGroup.rotation.y = -elapsed * (rotSpeed * 1.15);

    if ((charge > 0.01 && sun > 0.1) || petrified) {
      crystalCoreMat.emissive.set(petrified ? '#fff2b0' : '#90e8ff');
      crystalCoreMat.emissiveIntensity = (0.7 + charge * 2.8) * Math.max(0.35, sun) + (petrified ? 1.0 : 0);
      crystalLight.color.set(petrified ? '#ffe59c' : '#99eeff');
      crystalLight.intensity = (3.5 + charge * 18) * Math.max(0.25, sun);
      pitBlastLight.intensity = (4 + charge * 20) * sun + (petrified ? 10 : 0);
      pitSigilMat.emissiveIntensity = (0.2 + charge * 2.6) * sun + (petrified ? 0.6 : 0);
      petrifyRingMat.opacity = Math.min(0.84, charge * 0.78 * sun + (petrified ? 0.2 : 0));
      petrifyRing.scale.setScalar(0.95 + charge * 0.25);
    } else {
      crystalCoreMat.emissive.set('#1e5273');
      crystalCoreMat.emissiveIntensity = 0.28 + 0.22 * sun;
      crystalLight.color.set('#3f89b2');
      crystalLight.intensity = 0.55 + 1.2 * sun;
      pitBlastLight.intensity = 0;
      pitSigilMat.emissiveIntensity = 0.03;
      petrifyRingMat.opacity = 0;
    }
  };

  const syncDoo = (doo: DooState, elapsed: number, catchLunge = 0) => {
    dooRoot.position.set(doo.x, 0, doo.z);
    dooRoot.rotation.y = doo.yaw;

    // Stone petrification blend
    const pet = doo.petrifyProgress;
    dooSkinMat.color.copy(dooSkinBase).lerp(dooSkinStone, pet);
    const moving = doo.state === 'patrol' || doo.state === 'investigate' || doo.state === 'chase';
    const strideFreq = doo.state === 'chase' ? 7.4 : doo.state === 'investigate' ? 5.0 : 3.2;
    const stride = moving ? Math.sin(elapsed * strideFreq) * (1 - pet) : 0;

    dooLeftLeg.rotation.x = stride * 0.44;
    dooRightLeg.rotation.x = -stride * 0.44;
    dooBodyPivot.position.y = moving ? Math.abs(stride) * 0.11 : 0;
    dooBodyPivot.rotation.x = catchLunge > 0 ? 0.12 * catchLunge : doo.state === 'chase' ? 0.16 : 0.05;

    // Erratic unsettling head-tilt when hunting sounds or lunging
    const tiltAmt =
      catchLunge > 0
        ? Math.sin(elapsed * 32) * 0.12
        : doo.state === 'investigate'
          ? Math.sin(elapsed * 2.1) * 0.22
          : doo.state === 'chase'
            ? Math.sin(elapsed * 5.2) * 0.16
            : Math.sin(elapsed * 0.9) * 0.06;
    dooHead.rotation.z = tiltAmt * (1 - pet);
    dooHead.position.z = 0.56 + catchLunge * 0.14;

    // Swinging clawed arms or violent lunge reaching out toward camera edges
    const reachAngle = -(doo.armReach * 1.45 + catchLunge * 1.38);
    dooLeftArm.rotation.x = -stride * 0.36 + reachAngle;
    dooRightArm.rotation.x = stride * 0.36 + reachAngle;
    dooLeftArm.rotation.z = catchLunge * -0.34;
    dooRightArm.rotation.z = catchLunge * 0.34;

    // Huge bloodshot eye widens furiously on chase/lunge, closes as Döö turns to stone
    const eyeOpen = Math.max(doo.eyeOpen, catchLunge);
    dooEye.scale.set(1.38, Math.max(0.08, 0.78 * eyeOpen + catchLunge * 0.25), 1);
    dooPupil.visible = eyeOpen > 0.2;
    const eyeGlow = eyeOpen * (1 - pet);
    dooEyeMat.color.setRGB(
      (1.0 + catchLunge * 0.4) * eyeGlow,
      (0.76 - catchLunge * 0.32) * eyeGlow,
      (0.55 - catchLunge * 0.35) * eyeGlow
    );
    dooEyeGlow.color.set(catchLunge > 0.2 || doo.state === 'chase' ? '#ff3a1a' : '#ff7b36');
    dooEyeGlow.intensity = (doo.state === 'chase' ? 5.2 : 2.6) * eyeGlow + catchLunge * 9.0;
  };

  const getDooFaceWorldPos = (out: THREE.Vector3): THREE.Vector3 => {
    dooRoot.updateMatrixWorld(true);
    return dooHead.getWorldPosition(out);
  };

  const warmTextures = (renderer: THREE.WebGLRenderer): void => {
    renderer.initTexture(bloodEyeTex);
    renderer.initTexture(faceTex);
  };

  const syncRocks = (rocks: ReadonlyArray<ThrownRockVisual>) => {
    for (let i = 0; i < maxRocks; i++) {
      const mesh = rockMeshes[i];
      const r = rocks[i];
      if (!r || !r.active) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.position.set(r.x, r.y, r.z);
    }
  };

  const syncScares = (
    active: ActiveSulaimanScare | null,
    pilePos: { x: number; z: number; visible: boolean },
    elapsed = 0
  ) => {
    neatPileGroup.visible = pilePos.visible;
    if (pilePos.visible) {
      neatPileGroup.position.set(pilePos.x, 0, pilePos.z);
    }

    breathingRock.visible = false;
    beamFaceMesh.visible = false;
    darkEyeGroup.visible = false;
    scareLight.intensity = 0;

    if (pilePos.visible && !active) {
      scareLight.color.set('#cbd8e8');
      scareLight.distance = 2.6;
      scareLight.position.set(pilePos.x, 0.55, pilePos.z);
      scareLight.intensity = 0.95;
    }

    if (!active) return;

    if (active.kind === 'breathing_rock') {
      breathingRock.visible = true;
      breathingRock.position.set(active.x, 0, active.z);
      breathingRock.rotation.y = active.yaw;
      const swell = 1.0 + active.intensity * 0.28;
      breathingRock.scale.set(1.0 + active.intensity * 0.14, swell, 1.0 + active.intensity * 0.16);
      breathFissure.scale.set(1.0, 0.7 + active.intensity * 2.1, 1);
    } else if (active.kind === 'beam_face') {
      beamFaceMesh.visible = true;
      beamFaceMesh.position.set(active.x, active.y + active.intensity * 0.14, active.z);
      beamFaceMesh.rotation.y = active.yaw;
      beamFaceMat.opacity = Math.max(0, Math.min(0.96, active.intensity * 1.15));
    } else if (active.kind === 'dark_eye') {
      darkEyeGroup.visible = true;
      darkEyeGroup.position.set(active.x, active.y, active.z);
      darkEyeGroup.rotation.y = active.yaw;
      const open = Math.max(0, Math.min(1, active.intensity));
      darkEyeOuterMat.opacity = Math.min(0.98, open * 1.25);
      darkEyePupilMat.opacity = Math.min(0.98, open * 1.3);
      // Eyelids physically slide apart out of pitch blackness
      darkLidUpper.position.y = 0.36 + open * 0.56;
      darkLidLower.position.y = -0.36 - open * 0.56;
      // Eerie twitching pupil darting side-to-side while staring at player
      darkEyePupil.position.x = Math.sin(elapsed * 9.5) * 0.085 + Math.cos(elapsed * 21) * 0.02;
      scareLight.color.set('#ff6e2a');
      scareLight.distance = 5.2;
      scareLight.position.set(
        active.x + Math.sin(active.yaw) * 0.65,
        active.y,
        active.z + Math.cos(active.yaw) * 0.65
      );
      scareLight.intensity = open * 2.4;
    }
  };

  const updateAtmosphere = (elapsed: number) => {
    for (const fl of emberLights) {
      fl.light.intensity = fl.base + Math.sin(elapsed * 6.5 + fl.phase) * 0.14 + Math.cos(elapsed * 11.2 + fl.phase) * 0.08;
    }
    for (const fm of emberFlames) {
      fm.mesh.scale.y = 0.92 + Math.sin(elapsed * 8.4 + fm.phase) * 0.12;
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    texs.forEach((t) => t.dispose());
  };

  return {
    group,
    syncMirrors,
    syncBeams,
    syncCrystalState,
    syncDoo,
    getDooFaceWorldPos,
    warmTextures,
    syncRocks,
    syncScares,
    updateAtmosphere,
    dispose,
  };
}
