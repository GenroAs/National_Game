import * as THREE from 'three';
import {
  TASH_CELL,
  TASH_COLS,
  TASH_DOORWAYS,
  TASH_DOORWAY_JAMBS,
  TASH_GRID,
  TASH_HEARTH_PALLET_POS,
  TASH_HEARTH_POS,
  TASH_HEARTH_RADIUS,
  TASH_HIDING_SPOTS,
  TASH_LOW_ARCH_HEIGHT,
  TASH_MAIN_DOOR_POS,
  TASH_PIT_FLOOR_Y,
  TASH_PIT_HALF_SIZE,
  TASH_PIT_POS,
  TASH_ROOMS,
  TASH_ROWS,
  TASH_STD_ARCH_HEIGHT,
  TASH_WELL_OUTER_RADIUS,
  TASH_WELL_POS,
  TashFloorType,
  getRoomCenterWorld,
  gridToWorld,
  isCellWalkable,
} from './tashRabatMap';
import { CellShardSpot, TUNDUK_SHARD_ORDER, TundukShardId } from './tashRabatItems';
import { buildTashRabatProps, TashPropsResult } from './tashRabatProps';
import { BuranaTexturePack } from './textures';

const WATER_TIGHT_WALL_HEIGHT = 4.15;

export interface TashRabatSconce {
  light: THREE.PointLight;
  flame: THREE.Mesh;
  baseIntensity: number;
  phase: number;
}

export interface TashRabatWorld {
  group: THREE.Group;
  hearthLight: THREE.PointLight;
  hearthEmbers: THREE.Points;
  dustPoints: THREE.Points;
  sconces: TashRabatSconce[];
  mainDoorSocket: THREE.Mesh;
  cellShardPedestal: THREE.Group;
  worldShards: Record<TundukShardId, THREE.Group>;
  doorSocketShards: Record<TundukShardId, THREE.Group>;
  setCellShardPosition: (spot: CellShardSpot) => void;
  setShardStates: (
    statuses: Record<TundukShardId, 'world' | 'carried' | 'inserted'>,
    wellPullProgress: number,
    doorOpenProgress: number,
    dawnIntensity: number,
    showPalletHearthShard?: boolean
  ) => void;
  setHidingDoorOpen: (spotId: string, openAmount: number) => void;
  setSconceBlackoutProgress: (progress: number, active: boolean) => void;
  setWellSecondFaceOpacity: (opacity: number) => void;
  setBeshikRocking: (active: boolean, elapsed: number) => void;
  setTravelersVisible: (count: number) => void;
  setScratchMarksVisible: (visible: boolean) => void;
  update: (elapsed: number) => void;
  dispose: () => void;
}

function makeTiledTexture(base: THREE.Texture, rx: number, ry: number): THREE.Texture {
  const clone =
    base.image instanceof HTMLCanvasElement ? new THREE.CanvasTexture(base.image) : base.clone();
  clone.wrapS = THREE.RepeatWrapping;
  clone.wrapT = THREE.RepeatWrapping;
  clone.repeat.set(rx, ry);
  clone.colorSpace = base.colorSpace;
  return clone;
}

function buildSlateWallTextures(): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const cA = document.createElement('canvas');
  cA.width = 256;
  cA.height = 256;
  const ctxA = cA.getContext('2d')!;
  const cB = document.createElement('canvas');
  cB.width = 256;
  cB.height = 256;
  const ctxB = cB.getContext('2d')!;

  ctxA.fillStyle = '#262b33';
  ctxA.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#383838';
  ctxB.fillRect(0, 0, 256, 256);

  const rows = 10;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = 4 + (r % 2);
    let x = -((r % 3) * 14);
    let idx = 0;
    while (x < 256) {
      const seed = Math.abs(Math.sin((r * 31 + idx * 17) * 12.9898) * 43758.5453) % 1;
      const w = 256 / cols + (seed - 0.5) * 20;
      const shade = Math.floor(72 + seed * 46);
      const blueShift = Math.floor(6 + seed * 8);
      ctxA.fillStyle = `rgb(${shade},${shade + 3},${shade + blueShift})`;
      ctxA.fillRect(x + 2, y + 2, w - 4, rowH - 4);
      ctxA.fillStyle = `rgba(180,194,214,0.12)`;
      ctxA.fillRect(x + 2, y + 2, w - 4, 2);
      const bv = Math.floor(155 + seed * 75);
      ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctxB.fillRect(x + 2, y + 2, w - 4, rowH - 4);
      x += w;
      idx++;
    }
  }
  const albedo = new THREE.CanvasTexture(cA);
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(cB);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.colorSpace = THREE.NoColorSpace;
  return { albedo, bump };
}

function buildGravelTextures(): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const cA = document.createElement('canvas');
  cA.width = 256;
  cA.height = 256;
  const ctxA = cA.getContext('2d')!;
  const cB = document.createElement('canvas');
  cB.width = 256;
  cB.height = 256;
  const ctxB = cB.getContext('2d')!;

  ctxA.fillStyle = '#474c52';
  ctxA.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#606060';
  ctxB.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const s = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
    const r1 = s - Math.floor(s);
    const s2 = Math.sin(i * 78.233 + 1.92) * 43758.5453;
    const r2 = s2 - Math.floor(s2);
    const s3 = Math.sin(i * 39.42 + 7.3) * 43758.5453;
    const r3 = s3 - Math.floor(s3);
    const x = r1 * 256;
    const y = r2 * 256;
    const w = 1.6 + r3 * 4.5;
    const h = 1.4 + ((i * 17) % 10) * 0.35;
    const v = Math.floor(58 + r3 * 72);
    ctxA.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctxA.fillRect(x, y, w, h);
    const bv = Math.floor(90 + r3 * 145);
    ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxB.fillRect(x, y, w, h);
  }
  const albedo = new THREE.CanvasTexture(cA);
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(cB);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.colorSpace = THREE.NoColorSpace;
  return { albedo, bump };
}

function buildEarthTextures(): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const cA = document.createElement('canvas');
  cA.width = 256;
  cA.height = 256;
  const ctxA = cA.getContext('2d')!;
  const cB = document.createElement('canvas');
  cB.width = 256;
  cB.height = 256;
  const ctxB = cB.getContext('2d')!;

  ctxA.fillStyle = '#4c4136';
  ctxA.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#767676';
  ctxB.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i++) {
    const r1 = (Math.sin(i * 19.31 + 2.7) * 43758.5453) % 1;
    const r2 = (Math.sin(i * 47.17 + 8.1) * 43758.5453) % 1;
    const r3 = (Math.sin(i * 91.53 + 3.3) * 43758.5453) % 1;
    const x = Math.abs(r1) * 256;
    const y = Math.abs(r2) * 256;
    const rad = 3 + Math.abs(r3) * 14;
    const d = Math.floor(Math.abs(r3) * 26 - 13);
    ctxA.fillStyle = `rgba(${78 + d},${66 + d},${54 + d},0.36)`;
    ctxA.beginPath();
    ctxA.arc(x, y, rad, 0, Math.PI * 2);
    ctxA.fill();
    const bv = Math.floor(118 + d * 2.5);
    ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
    ctxB.beginPath();
    ctxB.arc(x, y, rad * 0.9, 0, Math.PI * 2);
    ctxB.fill();
  }
  const albedo = new THREE.CanvasTexture(cA);
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(cB);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.colorSpace = THREE.NoColorSpace;
  return { albedo, bump };
}

function buildDawnBackdropTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#1e2c52');
  grad.addColorStop(0.32, '#624869');
  grad.addColorStop(0.58, '#d97a4f');
  grad.addColorStop(0.76, '#f6c373');
  grad.addColorStop(0.88, '#fff0c4');
  grad.addColorStop(1.0, '#724d3b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft rising alpine sun disc
  const sun = ctx.createRadialGradient(256, 355, 8, 256, 355, 190);
  sun.addColorStop(0, 'rgba(255, 252, 232, 0.98)');
  sun.addColorStop(0.25, 'rgba(255, 214, 130, 0.72)');
  sun.addColorStop(0.6, 'rgba(244, 146, 82, 0.25)');
  sun.addColorStop(1, 'rgba(244, 146, 82, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 512, 512);

  // Distant Tian Shan mountain ridges framing the dawn horizon
  ctx.fillStyle = 'rgba(42, 34, 52, 0.75)';
  ctx.beginPath();
  ctx.moveTo(0, 512);
  ctx.lineTo(0, 392);
  ctx.lineTo(68, 344);
  ctx.lineTo(148, 378);
  ctx.lineTo(222, 332);
  ctx.lineTo(295, 368);
  ctx.lineTo(366, 324);
  ctx.lineTo(445, 362);
  ctx.lineTo(512, 336);
  ctx.lineTo(512, 512);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(28, 20, 26, 0.9)';
  ctx.beginPath();
  ctx.moveTo(0, 512);
  ctx.lineTo(0, 424);
  ctx.lineTo(92, 395);
  ctx.lineTo(188, 418);
  ctx.lineTo(260, 398);
  ctx.lineTo(348, 420);
  ctx.lineTo(432, 388);
  ctx.lineTo(512, 412);
  ctx.lineTo(512, 512);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildShirdakTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#33221c';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#7e5534';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 228, 228);

  ctx.strokeStyle = '#a4794a';
  ctx.lineWidth = 4;
  ctx.strokeRect(30, 30, 196, 196);

  // Subtle geometric Kyrgyz diamond motif
  ctx.fillStyle = '#5c2620';
  ctx.beginPath();
  ctx.moveTo(128, 56);
  ctx.lineTo(192, 128);
  ctx.lineTo(128, 200);
  ctx.lineTo(64, 128);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#be8d52';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#2c1e18';
  ctx.beginPath();
  ctx.moveTo(128, 92);
  ctx.lineTo(160, 128);
  ctx.lineTo(128, 164);
  ctx.lineTo(96, 128);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildWellReflectionFaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Subtle moonlight ripple halo framing the water mirror
  const halo = ctx.createRadialGradient(128, 128, 22, 128, 128, 122);
  halo.addColorStop(0, 'rgba(130, 178, 220, 0.36)');
  halo.addColorStop(0.55, 'rgba(65, 112, 160, 0.22)');
  halo.addColorStop(1, 'rgba(16, 36, 58, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(186, 216, 245, 0.32)';
  ctx.lineWidth = 2.5;
  for (const r of [76, 98, 114]) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Uncanny pale submerged face staring straight UP out of the well center-right
  const gx = 132;
  const gy = 128;
  const skin = ctx.createRadialGradient(gx, gy - 6, 12, gx, gy, 84);
  skin.addColorStop(0, 'rgba(226, 236, 248, 0.96)');
  skin.addColorStop(0.55, 'rgba(176, 198, 222, 0.88)');
  skin.addColorStop(0.84, 'rgba(84, 110, 140, 0.44)');
  skin.addColorStop(1, 'rgba(20, 38, 62, 0)');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(gx, gy, 64, 82, -0.06, 0, Math.PI * 2);
  ctx.fill();

  // Dark wispy hair framing the submerged visage
  ctx.strokeStyle = 'rgba(10, 12, 20, 0.78)';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(gx, gy - 8, 64, Math.PI * 0.92, Math.PI * 2.08);
  ctx.stroke();

  // Deep hollow eye sockets with bright copper pupils staring straight up
  for (const sx of [-1, 1]) {
    const ex = gx + sx * 23;
    const ey = gy - 16;
    ctx.fillStyle = 'rgba(6, 7, 12, 0.96)';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 14.5, 11.5, sx * 0.08, 0, Math.PI * 2);
    ctx.fill();

    const iris = ctx.createRadialGradient(ex, ey, 1, ex, ey, 6.2);
    iris.addColorStop(0, 'rgba(255, 228, 175, 1)');
    iris.addColorStop(0.55, 'rgba(244, 148, 64, 0.95)');
    iris.addColorStop(1, 'rgba(120, 48, 18, 0)');
    ctx.fillStyle = iris;
    ctx.beginPath();
    ctx.arc(ex, ey, 6.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint nose bridge shadow
  ctx.strokeStyle = 'rgba(42, 54, 72, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(gx, gy - 4);
  ctx.lineTo(gx - 3, gy + 14);
  ctx.stroke();

  // Hollow stretched screaming mouth
  ctx.fillStyle = 'rgba(8, 6, 12, 0.94)';
  ctx.beginPath();
  ctx.ellipse(gx, gy + 36, 19, 25, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildClawScratchesTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // 4 deep parallel copper-stained gouge marks across stone/earth floor
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const offset = -36 + i * 24;
    ctx.strokeStyle = 'rgba(24, 10, 8, 0.88)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(42 + offset, 26);
    ctx.quadraticCurveTo(128 + offset * 0.85, 128, 185 + offset * 1.15, 226);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(165, 86, 44, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(42 + offset, 26);
    ctx.quadraticCurveTo(128 + offset * 0.85, 128, 185 + offset * 1.15, 226);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function isInsideOpeningFootprint(
  wx: number,
  wz: number,
  centerX: number,
  centerZ: number,
  radius: number
): boolean {
  return Math.hypot(wx - centerX, wz - centerZ) < radius * 0.92;
}

// Create a watertight rectangular stone ceiling deck with one or more elliptical dome cutouts
function createDomeDeckGeometry(
  width: number,
  depth: number,
  thickness: number,
  holes: Array<{ cx: number; cz: number; rx: number; rz: number }>
): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hd = depth / 2;
  const outer = new THREE.Shape();
  outer.moveTo(-hw, -hd);
  outer.lineTo(hw, -hd);
  outer.lineTo(hw, hd);
  outer.lineTo(-hw, hd);
  outer.closePath();

  for (const h of holes) {
    const hole = new THREE.Path();
    // Shape Y maps to -worldZ after rotation.x = -Math.PI / 2
    hole.absellipse(h.cx, -h.cz, h.rx, h.rz, 0, Math.PI * 2, true, 0);
    outer.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 24,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

// Builds the iconic carved diamond-waisted cross-tie bar binding 3 parallel chamgarak rods
function createDiamondTieBarGeometry(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const s = new THREE.Shape();
  // Distinct Kyrgyz hourglass/diamond silhouette matching reference photo
  s.moveTo(-hw, 0);
  s.quadraticCurveTo(-hw * 0.65, hh * 0.95, -hw * 0.34, hh * 0.48);
  s.lineTo(-hw * 0.22, hh * 0.22);
  s.lineTo(0, hh * 1.15);
  s.lineTo(hw * 0.22, hh * 0.22);
  s.lineTo(hw * 0.34, hh * 0.48);
  s.quadraticCurveTo(hw * 0.65, hh * 0.95, hw, 0);
  s.quadraticCurveTo(hw * 0.65, -hh * 0.95, hw * 0.34, -hh * 0.48);
  s.lineTo(hw * 0.22, -hh * 0.22);
  s.lineTo(0, -hh * 1.15);
  s.lineTo(-hw * 0.22, -hh * 0.22);
  s.lineTo(-hw * 0.34, -hh * 0.48);
  s.quadraticCurveTo(-hw * 0.65, -hh * 0.95, -hw, 0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSize: 0.004,
    bevelThickness: 0.004,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * Authentic Kyrgyz Tunduk fragment based directly on the traditional red
 * yurt crown: curved crimson hoop quarter-arc cut cleanly at 45 deg diagonals,
 * containing ONE complete arm of 3 parallel curved chamgarak arches bound by
 * the signature pinched-diamond carved cross-tie bar.
 * When all 4 shards lock together they form the exact 3x3 crisscross Tunduk.
 */
function createTundukQuadrantGroup(
  quadrantIndex: number,
  crimsonWoodMat: THREE.Material,
  darkWoodEdgeMat: THREE.Material,
  notchMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  radius = 0.36
): THREE.Group {
  const g = new THREE.Group();
  // Diagonal X orientation (+45°) matching the authentic Kyrgyz flag Tunduk!
  const armAngles = [Math.PI / 4, -Math.PI / 4, (-3 * Math.PI) / 4, (3 * Math.PI) / 4];
  const armAngle = armAngles[quadrantIndex % 4];
  const armGroup = new THREE.Group();
  armGroup.rotation.z = armAngle;

  // Curved outer red birchwood hoop arc spanning -44° to +44° around this arm's +X axis
  const arcSpan = Math.PI / 2 - 0.035;
  const arcGeo = trackGeo(new THREE.TorusGeometry(radius, 0.025, 10, 20, arcSpan));
  const arc = new THREE.Mesh(arcGeo, crimsonWoodMat);
  arc.rotation.z = -arcSpan / 2;
  armGroup.add(arc);

  // Subtle dark outer binding band & recessed uuk pole sockets around the rim
  const notchGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.012, 0.028));
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.145;
    const notch = new THREE.Mesh(notchGeo, notchMat);
    notch.position.set(Math.cos(a) * (radius + 0.012), Math.sin(a) * (radius + 0.012), 0);
    notch.rotation.z = a;
    armGroup.add(notch);
  }

  // Three parallel chamgarak rods arching gently outward (+Z bow) from center toward the hoop!
  const rodOffsets = [-0.048, 0, 0.048];
  const innerStart = 0.0; // meets the perpendicular 3-rod bundle at center for true 3x3 lattice!
  const rodDepthOffset = quadrantIndex % 2 === 0 ? 0.008 : -0.008; // authentic woven over/under feel

  for (const ry of rodOffsets) {
    // Chord length stopping accurately inside the circular hoop
    const outerX = Math.sqrt(Math.max(0.01, radius * radius - ry * ry)) - 0.006;
    const p0 = new THREE.Vector3(innerStart, ry, rodDepthOffset + 0.024);
    const p1 = new THREE.Vector3(outerX * 0.52, ry, rodDepthOffset + 0.018);
    const p2 = new THREE.Vector3(outerX, ry, 0.0);
    const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 10, 0.011, 7, false));
    const rod = new THREE.Mesh(tubeGeo, crimsonWoodMat);
    armGroup.add(rod);
  }

  // Signature pinched-diamond carved cross-tie bar binding the 3 rods together near the rim
  const tieGeo = trackGeo(createDiamondTieBarGeometry(0.165, 0.036, 0.024));
  const tieBar = new THREE.Mesh(tieGeo, crimsonWoodMat);
  tieBar.rotation.z = Math.PI / 2;
  tieBar.position.set(radius * 0.64, 0, rodDepthOffset + 0.015);
  armGroup.add(tieBar);

  // Thin weathered dark wood seam caps where fracture meets center hoop
  const capGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.028, 0.028));
  for (const sign of [-1, 1]) {
    const a = sign * (arcSpan / 2);
    const cap = new THREE.Mesh(capGeo, darkWoodEdgeMat);
    cap.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    cap.rotation.z = a;
    armGroup.add(cap);
  }

  g.add(armGroup);
  return g;
}

export function buildTashRabatWorld(
  textures: BuranaTexturePack,
  enableShadows: boolean,
  useBumpMaps = true
): TashRabatWorld {
  const group = new THREE.Group();
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTex.push(t);
    return t;
  };

  // Materials
  const slateWallTex = buildSlateWallTextures();
  trackTex(slateWallTex.albedo);
  trackTex(slateWallTex.bump);
  const wallColorTex = trackTex(makeTiledTexture(slateWallTex.albedo, 1.0, 2.2));
  const wallBumpTex = trackTex(makeTiledTexture(slateWallTex.bump, 1.0, 2.2));
  const stoneWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c8d1de'),
      map: wallColorTex,
      bumpMap: useBumpMaps ? wallBumpTex : null,
      bumpScale: 0.08,
      roughness: 0.95,
      metalness: 0.04,
    })
  );

  const trimStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#808a98'),
      map: trackTex(makeTiledTexture(textures.stoneAlbedo, 1.2, 1.2)),
      bumpMap: useBumpMaps ? trackTex(makeTiledTexture(textures.stoneBump, 1.2, 1.2)) : null,
      bumpScale: 0.07,
      roughness: 0.94,
      metalness: 0.05,
    })
  );

  const floorStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#95a0ae'),
      map: trackTex(makeTiledTexture(textures.stoneAlbedo, 0.9, 0.9)),
      bumpMap: useBumpMaps ? trackTex(makeTiledTexture(textures.stoneBump, 0.9, 0.9)) : null,
      bumpScale: 0.06,
      roughness: 0.88,
      metalness: 0.06,
    })
  );

  const gravelTex = buildGravelTextures();
  trackTex(gravelTex.albedo);
  trackTex(gravelTex.bump);
  const floorGravelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#b6bec9'),
      map: gravelTex.albedo,
      bumpMap: useBumpMaps ? gravelTex.bump : null,
      bumpScale: 0.1,
      roughness: 0.98,
      metalness: 0.02,
    })
  );

  const earthTex = buildEarthTextures();
  trackTex(earthTex.albedo);
  trackTex(earthTex.bump);
  const floorEarthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#bda996'),
      map: earthTex.albedo,
      bumpMap: useBumpMaps ? earthTex.bump : null,
      bumpScale: 0.07,
      roughness: 0.99,
      metalness: 0.01,
    })
  );

  const ceilingStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#646d7a'),
      map: trackTex(makeTiledTexture(textures.stoneAlbedo, 0.72, 0.72)),
      bumpMap: useBumpMaps ? trackTex(makeTiledTexture(textures.stoneBump, 0.72, 0.72)) : null,
      bumpScale: 0.05,
      roughness: 0.96,
      metalness: 0.03,
      side: THREE.DoubleSide,
    })
  );

  const domeStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#b4becb'),
      map: trackTex(makeTiledTexture(slateWallTex.albedo, 4.0, 2.2)),
      bumpMap: useBumpMaps ? trackTex(makeTiledTexture(slateWallTex.bump, 4.0, 2.2)) : null,
      bumpScale: 0.07,
      roughness: 0.93,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );

  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#634733'),
      map: trackTex(makeTiledTexture(textures.woodAlbedo, 1.0, 1.5)),
      bumpMap: useBumpMaps ? trackTex(makeTiledTexture(textures.woodBump, 1.0, 1.5)) : null,
      bumpScale: 0.06,
      roughness: 0.86,
      metalness: 0.04,
    })
  );

  // Authentic aged Kyrgyz lacquered crimson wood for the real Tunduk (matching reference photo!)
  const tundukWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ad241c'),
      map: trackTex(makeTiledTexture(textures.woodAlbedo, 1.2, 1.2)),
      roughness: 0.56,
      metalness: 0.06,
      emissive: new THREE.Color('#380a07'),
      emissiveIntensity: 0.25,
    })
  );

  const tundukBrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4a2016'),
      roughness: 0.78,
      metalness: 0.12,
    })
  );

  const tundukGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1d0f0c'),
      roughness: 0.92,
      metalness: 0.1,
    })
  );

  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2d3138'),
      roughness: 0.56,
      metalness: 0.78,
    })
  );

  const copperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#b66a3d'),
      roughness: 0.32,
      metalness: 0.86,
    })
  );

  // Collect instanced matrices
  const floorMatrices: Record<TashFloorType, THREE.Matrix4[]> = {
    stone: [],
    gravel: [],
    earth: [],
  };
  const wallMatrices: THREE.Matrix4[] = [];
  const wallCapMatrices: THREE.Matrix4[] = [];
  const ceilingMatrices: THREE.Matrix4[] = [];
  const lintelMatrices: THREE.Matrix4[] = [];
  const jambMatrices: THREE.Matrix4[] = [];

  const dummy = new THREE.Object3D();
  const domedRoomIds = new Set(TASH_ROOMS.filter((r) => r.dome).map((r) => r.id));

  for (let r = 0; r < TASH_ROWS; r++) {
    for (let c = 0; c < TASH_COLS; c++) {
      const cell = TASH_GRID[r][c];
      const { x, z } = gridToWorld(c, r);

      if (!cell.walkable) {
        // Leave main entrance portal cutout open behind the double oak doors so ZERO wall clips through when opened!
        if (r === 35 && c >= 16 && c <= 18) continue;

        const touchesOpen =
          isCellWalkable(c + 1, r) ||
          isCellWalkable(c - 1, r) ||
          isCellWalkable(c, r + 1) ||
          isCellWalkable(c, r - 1) ||
          isCellWalkable(c + 1, r + 1) ||
          isCellWalkable(c - 1, r + 1) ||
          isCellWalkable(c + 1, r - 1) ||
          isCellWalkable(c - 1, r - 1);
        if (!touchesOpen) continue;

        dummy.position.set(x, WATER_TIGHT_WALL_HEIGHT / 2, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wallMatrices.push(dummy.matrix.clone());

        dummy.position.set(x, 0.14, z);
        dummy.scale.set(1.03, 1, 1.03);
        dummy.updateMatrix();
        wallCapMatrices.push(dummy.matrix.clone());
        continue;
      }

      const inPitHole =
        Math.abs(x - TASH_PIT_POS.x) < TASH_PIT_HALF_SIZE - 0.1 &&
        Math.abs(z - TASH_PIT_POS.z) < TASH_PIT_HALF_SIZE - 0.1;
      const inWellHole = isInsideOpeningFootprint(
        x,
        z,
        TASH_WELL_POS.x,
        TASH_WELL_POS.z,
        TASH_WELL_OUTER_RADIUS - 0.25
      );

      if (!inPitHole && !inWellHole) {
        dummy.position.set(x, -0.05, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        floorMatrices[cell.floor].push(dummy.matrix.clone());
      }

      // Place flat ceiling slabs over all non-domed rooms AND over doorways
      if (cell.isDoorway || !cell.roomId || !domedRoomIds.has(cell.roomId)) {
        const ceilY = cell.isDoorway ? WATER_TIGHT_WALL_HEIGHT - 0.18 : Math.max(cell.ceilingHeight, 2.72);
        dummy.position.set(x, ceilY + 0.14, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ceilingMatrices.push(dummy.matrix.clone());
      }

      // Automatic vertical stone transom walls sealing ANY ceiling-height step between neighboring walkable cells!
      if (!cell.isDoorway) {
        const myH = cell.ceilingHeight;
        const dirs: Array<[number, number]> = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        for (const [dc, dr] of dirs) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nc >= TASH_COLS || nr < 0 || nr >= TASH_ROWS) continue;
          const nb = TASH_GRID[nr][nc];
          if (!nb.walkable || nb.isDoorway) continue;
          if (nb.ceilingHeight > myH + 0.04) {
            const gapH = nb.ceilingHeight - myH + 0.36;
            const beam = new THREE.Mesh(
              trackGeo(
                new THREE.BoxGeometry(
                  dc !== 0 ? 0.22 : TASH_CELL + 0.24,
                  gapH,
                  dr !== 0 ? 0.22 : TASH_CELL + 0.24
                )
              ),
              stoneWallMat
            );
            beam.position.set(
              x + (dc * TASH_CELL) / 2,
              myH + gapH / 2 - 0.04,
              z + (dr * TASH_CELL) / 2
            );
            group.add(beam);
          }
        }
      }
    }
  }

  // Thick exterior upper parapet walls for Hall 15 so walls rise seamlessly from corridor roofs to the 4.8m ceiling deck
  const hall15 = TASH_ROOMS.find((rm) => rm.id === 'hall_15')!;
  const hall15Center = getRoomCenterWorld('hall_15');
  const hall15W = (hall15.maxCol - hall15.minCol + 1) * TASH_CELL;
  const hall15D = (hall15.maxRow - hall15.minRow + 1) * TASH_CELL;

  const capBot = 3.22;
  const capTop = 5.18;
  const capH = capTop - capBot;
  const capMidY = capBot + capH / 2;
  const highWallGeo = trackGeo(new THREE.BoxGeometry(hall15W + 0.9, capH, 0.55));
  const highWallSideGeo = trackGeo(new THREE.BoxGeometry(0.55, capH, hall15D + 0.9));

  const northCap = new THREE.Mesh(highWallGeo, stoneWallMat);
  northCap.position.set(hall15Center.x, capMidY - 0.1, hall15Center.z - hall15D / 2 - 0.22);
  const southCap = new THREE.Mesh(highWallGeo, stoneWallMat);
  southCap.position.set(hall15Center.x, capMidY, hall15Center.z + hall15D / 2 + 0.22);
  const westCap = new THREE.Mesh(highWallSideGeo, stoneWallMat);
  westCap.position.set(hall15Center.x - hall15W / 2 - 0.22, capMidY - 0.1, hall15Center.z);
  const eastCap = new THREE.Mesh(highWallSideGeo, stoneWallMat);
  eastCap.position.set(hall15Center.x + hall15W / 2 + 0.22, capMidY - 0.1, hall15Center.z);
  group.add(northCap, southCap, westCap, eastCap);

  // Also add small watertight masonry sealing blocks above the 4 corners of Hall 15 where wall thickness overlaps
  const northCorridorSeam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(TASH_CELL * 3.4, 0.55, 0.9)),
    stoneWallMat
  );
  northCorridorSeam.position.set(hall15Center.x, 3.35, hall15Center.z - hall15D / 2 - 0.1);
  group.add(northCorridorSeam);

  // Build doorway lintels for every blueprint doorway (extending cleanly up into walls)
  for (const door of TASH_DOORWAYS) {
    const { x, z } = gridToWorld(door.col, door.row);
    const clearH = door.low ? TASH_LOW_ARCH_HEIGHT : TASH_STD_ARCH_HEIGHT;
    const lintelH = WATER_TIGHT_WALL_HEIGHT - clearH + 0.22;

    dummy.position.set(x, clearH + lintelH / 2, z);
    dummy.rotation.set(0, door.axis === 'x' ? Math.PI / 2 : 0, 0);
    dummy.scale.set(1, lintelH, 1);
    dummy.updateMatrix();
    lintelMatrices.push(dummy.matrix.clone());
  }

  // Build doorway side jambs from the EXACT shared TASH_DOORWAY_JAMBS list (1-to-1 with hitboxes!)
  for (const jamb of TASH_DOORWAY_JAMBS) {
    dummy.position.set(jamb.x, jamb.height / 2, jamb.z);
    dummy.rotation.set(0, jamb.axis === 'x' ? Math.PI / 2 : 0, 0);
    dummy.scale.set(1, jamb.height / TASH_LOW_ARCH_HEIGHT, 1);
    dummy.updateMatrix();
    jambMatrices.push(dummy.matrix.clone());
  }

  // Instantiate floors
  const floorGeo = trackGeo(new THREE.BoxGeometry(TASH_CELL + 0.01, 0.1, TASH_CELL + 0.01));
  const floorMatMap: Record<TashFloorType, THREE.Material> = {
    stone: floorStoneMat,
    gravel: floorGravelMat,
    earth: floorEarthMat,
  };
  (['stone', 'gravel', 'earth'] as TashFloorType[]).forEach((type) => {
    const list = floorMatrices[type];
    if (list.length === 0) return;
    const mesh = new THREE.InstancedMesh(floorGeo, floorMatMap[type], list.length);
    mesh.receiveShadow = enableShadows;
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  });

  // Instantiate walls + plinths
  const wallGeo = trackGeo(new THREE.BoxGeometry(TASH_CELL + 0.01, WATER_TIGHT_WALL_HEIGHT, TASH_CELL + 0.01));
  const wallMesh = new THREE.InstancedMesh(wallGeo, stoneWallMat, wallMatrices.length);
  wallMesh.receiveShadow = enableShadows;
  wallMesh.castShadow = enableShadows;
  wallMatrices.forEach((m, i) => wallMesh.setMatrixAt(i, m));
  wallMesh.instanceMatrix.needsUpdate = true;
  wallMesh.computeBoundingSphere();
  group.add(wallMesh);

  const plinthGeo = trackGeo(new THREE.BoxGeometry(TASH_CELL, 0.28, TASH_CELL));
  const plinthMesh = new THREE.InstancedMesh(plinthGeo, trimStoneMat, wallCapMatrices.length);
  plinthMesh.receiveShadow = enableShadows;
  wallCapMatrices.forEach((m, i) => plinthMesh.setMatrixAt(i, m));
  plinthMesh.instanceMatrix.needsUpdate = true;
  plinthMesh.computeBoundingSphere();
  group.add(plinthMesh);

  // Instantiate flat ceilings
  const ceilGeo = trackGeo(new THREE.BoxGeometry(TASH_CELL + 0.1, 0.28, TASH_CELL + 0.1));
  const ceilMesh = new THREE.InstancedMesh(ceilGeo, ceilingStoneMat, ceilingMatrices.length);
  ceilingMatrices.forEach((m, i) => ceilMesh.setMatrixAt(i, m));
  ceilMesh.instanceMatrix.needsUpdate = true;
  ceilMesh.computeBoundingSphere();
  group.add(ceilMesh);

  // Instantiate doorway lintels & jambs
  const lintelGeo = trackGeo(new THREE.BoxGeometry(TASH_CELL + 0.08, 1.0, TASH_CELL + 0.02));
  const lintelMesh = new THREE.InstancedMesh(lintelGeo, trimStoneMat, lintelMatrices.length);
  lintelMesh.receiveShadow = enableShadows;
  lintelMatrices.forEach((m, i) => lintelMesh.setMatrixAt(i, m));
  lintelMesh.instanceMatrix.needsUpdate = true;
  lintelMesh.computeBoundingSphere();
  group.add(lintelMesh);

  const jambGeo = trackGeo(new THREE.BoxGeometry(0.19, TASH_LOW_ARCH_HEIGHT, TASH_CELL * 0.98));
  const jambMesh = new THREE.InstancedMesh(jambGeo, trimStoneMat, jambMatrices.length);
  jambMesh.receiveShadow = enableShadows;
  jambMatrices.forEach((m, i) => jambMesh.setMatrixAt(i, m));
  jambMesh.instanceMatrix.needsUpdate = true;
  jambMesh.computeBoundingSphere();
  group.add(jambMesh);

  // Outer black void floor plane far underneath to guarantee zero sky leaks around well/pit edges
  const abyssPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(80, 80)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x03050a }))
  );
  abyssPlane.rotation.x = -Math.PI / 2;
  abyssPlane.position.y = -4.6;
  group.add(abyssPlane);

  // ---- WATERTIGHT 3D STONE DOMES WITH CUTOUT CEILING DECKS ----
  // 1) Grand Dome over Hall 15 with Oculus & Moonlight Shaft
  const dome15Rx = hall15W * 0.43;
  const dome15Rz = hall15D * 0.43;
  const hall15DeckGeo = trackGeo(
    createDomeDeckGeometry(hall15W + 0.9, hall15D + 0.9, 0.34, [
      { cx: 0, cz: 0, rx: dome15Rx, rz: dome15Rz },
    ])
  );
  const hall15Deck = new THREE.Mesh(hall15DeckGeo, ceilingStoneMat);
  hall15Deck.position.set(hall15Center.x, 4.78, hall15Center.z);
  group.add(hall15Deck);

  const dome15Geo = trackGeo(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52));
  const dome15 = new THREE.Mesh(dome15Geo, domeStoneMat);
  dome15.scale.set(dome15Rx + 0.16, 3.68, dome15Rz + 0.16);
  dome15.position.set(hall15Center.x, 4.74, hall15Center.z);
  group.add(dome15);

  // Stone collar ring sealing the transition between flat corner deck and dome drum
  const drumRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(dome15Rx, 0.24, 10, 32)),
    trimStoneMat
  );
  drumRing.rotation.x = Math.PI / 2;
  drumRing.scale.set(1, dome15Rz / dome15Rx, 1);
  drumRing.position.set(hall15Center.x, 4.82, hall15Center.z);
  group.add(drumRing);

  // Oculus skylight disc at peak of Dome 15 (cold moonlight source)
  const oculusDisc = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(1.12, 24)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#7ca3d4'),
        side: THREE.DoubleSide,
      })
    )
  );
  oculusDisc.rotation.x = Math.PI / 2;
  oculusDisc.position.set(hall15Center.x, 8.34, hall15Center.z);
  group.add(oculusDisc);

  const oculusRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.14, 0.16, 8, 24)),
    trimStoneMat
  );
  oculusRim.rotation.x = Math.PI / 2;
  oculusRim.position.set(hall15Center.x, 8.28, hall15Center.z);
  group.add(oculusRim);

  // Volumetric moonlight cone descending softly from oculus toward hearth
  const moonBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#7fa8df'),
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const moonBeam = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.08, 2.95, 8.2, 24, 1, true)),
    moonBeamMat
  );
  moonBeam.position.set(hall15Center.x, 4.25, hall15Center.z);
  group.add(moonBeam);

  // 2) Watertight vaulted domes over cells 1-12, halls 13-14 (3 bays in 14!), alcoves, and well 25
  const smallDomeGeo = trackGeo(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52));
  const smallRingGeo = trackGeo(new THREE.TorusGeometry(1, 0.055, 8, 24));
  for (const room of TASH_ROOMS) {
    if (!room.dome || room.id === 'hall_15') continue;
    const rc = getRoomCenterWorld(room.id);
    const w = (room.maxCol - room.minCol + 1) * TASH_CELL;
    const d = (room.maxRow - room.minRow + 1) * TASH_CELL;

    const holes: Array<{ cx: number; cz: number; rx: number; rz: number }> = [];
    let rise = 1.1;

    if (room.id === 'hall_14') {
      // Three balanced vaulted dome bays along the monumental East Hall 14
      const rBay = Math.min(d * 0.42, 1.72);
      const spacing = w / 3;
      rise = 1.48;
      for (const bx of [-spacing, 0, spacing]) {
        holes.push({ cx: bx, cz: 0, rx: rBay, rz: rBay });
      }
      // Transverse stone ceiling ribs separating the 3 dome bays
      for (const rxPos of [-spacing * 0.5, spacing * 0.5]) {
        const rib = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.28, 0.32, d + 0.2)),
          trimStoneMat
        );
        rib.position.set(rc.x + rxPos, room.ceilingHeight - 0.14, rc.z);
        group.add(rib);
      }
    } else if (room.id === 'hall_13') {
      const rx = Math.min(w * 0.34, 2.35);
      const rz = Math.min(d * 0.42, 1.72);
      rise = 1.45;
      holes.push({ cx: 0, cz: 0, rx, rz });
      for (const rxPos of [-w * 0.29, w * 0.29]) {
        const rib = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.26, 0.28, d + 0.2)),
          trimStoneMat
        );
        rib.position.set(rc.x + rxPos, room.ceilingHeight - 0.12, rc.z);
        group.add(rib);
      }
    } else if (room.id === 'alcove_west' || room.id === 'alcove_east') {
      holes.push({ cx: 0, cz: 0, rx: Math.min(w * 0.42, 1.95), rz: Math.min(d * 0.42, 1.12) });
      rise = 0.95;
    } else {
      // Square/near-square cells 1-12 and Well 25
      const rad = Math.min(w, d) * 0.41;
      holes.push({ cx: 0, cz: 0, rx: rad, rz: rad });
      rise = 1.12;
    }

    const deckGeo = trackGeo(createDomeDeckGeometry(w + 0.5, d + 0.5, 0.32, holes));
    const deck = new THREE.Mesh(deckGeo, ceilingStoneMat);
    deck.position.set(rc.x, room.ceilingHeight, rc.z);
    group.add(deck);

    for (const h of holes) {
      const cup = new THREE.Mesh(smallDomeGeo, domeStoneMat);
      cup.scale.set(h.rx + 0.14, rise, h.rz + 0.14);
      cup.position.set(rc.x + h.cx, room.ceilingHeight - 0.02, rc.z + h.cz);
      group.add(cup);

      const collar = new THREE.Mesh(smallRingGeo, trimStoneMat);
      collar.rotation.x = Math.PI / 2;
      collar.scale.set(h.rx, h.rz, 1);
      collar.position.set(rc.x + h.cx, room.ceilingHeight + 0.02, rc.z + h.cz);
      group.add(collar);
    }

    if (room.id === 'well_25') {
      // Small cool moonlit oculus above Well 25
      const wellOculus = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(0.45, 16)),
        trackMat(new THREE.MeshBasicMaterial({ color: '#6b94c7', side: THREE.DoubleSide }))
      );
      wellOculus.rotation.x = Math.PI / 2;
      wellOculus.position.set(rc.x, room.ceilingHeight + rise - 0.06, rc.z);
      group.add(wellOculus);
    }
  }

  // ---- LANDMARK 1: CENTRAL HEARTH (очаг) IN ROOM 15 ----
  const hearthGroup = new THREE.Group();
  hearthGroup.position.set(TASH_HEARTH_POS.x, 0, TASH_HEARTH_POS.z);

  const hearthOuterRim = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(TASH_HEARTH_RADIUS + 0.06, TASH_HEARTH_RADIUS + 0.14, 0.34, 12)),
    trimStoneMat
  );
  hearthOuterRim.position.y = 0.17;
  hearthOuterRim.castShadow = enableShadows;
  hearthOuterRim.receiveShadow = enableShadows;
  hearthGroup.add(hearthOuterRim);

  const ashBed = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(TASH_HEARTH_RADIUS - 0.12, TASH_HEARTH_RADIUS - 0.14, 0.12, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#171514', roughness: 1 }))
  );
  ashBed.position.y = 0.305;
  hearthGroup.add(ashBed);

  const coalMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1d1816', roughness: 0.98 }));
  const hotCoalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#301007',
      emissive: new THREE.Color('#ff4e14'),
      emissiveIntensity: 1.65,
      roughness: 0.85,
    })
  );
  const deepEmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2b0d06',
      emissive: new THREE.Color('#d9300a'),
      emissiveIntensity: 1.15,
      roughness: 0.92,
    })
  );
  const coalGeo = trackGeo(new THREE.DodecahedronGeometry(0.11, 0));
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + (i % 3) * 0.2;
    const rad = i < 6 ? 0.14 + (i % 2) * 0.08 : 0.28 + (i % 3) * 0.09;
    const coal = new THREE.Mesh(coalGeo, i < 6 ? hotCoalMat : i < 12 ? deepEmberMat : coalMat);
    const sc = 0.7 + ((i * 7) % 5) * 0.14;
    coal.scale.set(sc * 1.15, sc * 0.65, sc);
    coal.position.set(Math.cos(ang) * rad, 0.36 + (i % 3) * 0.02, Math.sin(ang) * rad);
    coal.rotation.set(i * 0.5, i * 1.1, i * 0.3);
    hearthGroup.add(coal);
  }

  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.058, 0.072, 0.82, 7)), darkWoodMat);
    log.position.set(Math.cos(i * 1.45) * 0.15, 0.44 + (i % 2) * 0.05, Math.sin(i * 1.45) * 0.15);
    log.rotation.set(Math.PI / 2 - 0.24, i * 0.85, 0.12);
    hearthGroup.add(log);
  }

  const emberCount = 24;
  const emberPositions = new Float32Array(emberCount * 3);
  for (let i = 0; i < emberCount; i++) {
    emberPositions[i * 3] = (Math.random() - 0.5) * 0.48;
    emberPositions[i * 3 + 1] = 0.45 + Math.random() * 1.8;
    emberPositions[i * 3 + 2] = (Math.random() - 0.5) * 0.48;
  }
  const emberGeo = trackGeo(new THREE.BufferGeometry());
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
  const hearthEmbers = new THREE.Points(
    emberGeo,
    trackMat(
      new THREE.PointsMaterial({
        color: new THREE.Color('#ff9d4a'),
        size: 0.08,
        map: textures.glowSprite,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );
  hearthGroup.add(hearthEmbers);

  const hearthLight = new THREE.PointLight('#ff8f3f', 13.5, 18, 1.35);
  hearthLight.position.set(0, 1.25, 0);
  hearthGroup.add(hearthLight);
  group.add(hearthGroup);

  const domeMoonLight = new THREE.PointLight('#90b8ec', 9.2, 16, 1.2);
  domeMoonLight.position.set(hall15Center.x, 7.0, hall15Center.z);
  group.add(domeMoonLight);

  // Sleeping shirdak felt pallet beside the hearth + copper belt-clasp holder for Shard 4
  const palletGroup = new THREE.Group();
  palletGroup.position.set(TASH_HEARTH_PALLET_POS.x, 0, TASH_HEARTH_PALLET_POS.z);
  palletGroup.rotation.y = Math.PI * 0.24;

  const shirdakTex = trackTex(buildShirdakTexture());
  const rug = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.12, 0.04, 1.65)),
    trackMat(new THREE.MeshStandardMaterial({ map: shirdakTex, roughness: 0.96, metalness: 0.02 }))
  );
  rug.position.y = 0.02;
  palletGroup.add(rug);

  const pillow = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.14, 0.34)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#453129', roughness: 0.95 }))
  );
  pillow.position.set(0, 0.1, -0.52);
  palletGroup.add(pillow);

  // Coiled aged leather belt & hammered copper clasp resting on the pallet (Jez Tyrmak wears this in Part 3)
  const beltLoop = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.24, 0.028, 8, 20)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#2b1e16', roughness: 0.85 }))
  );
  beltLoop.rotation.x = Math.PI / 2;
  beltLoop.position.set(0.08, 0.075, 0.12);
  palletGroup.add(beltLoop);

  const clasp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.04, 0.12)), copperMat);
  clasp.position.set(0.08, 0.08, 0.35);
  palletGroup.add(clasp);

  const hearthShard = createTundukQuadrantGroup(3, tundukWoodMat, tundukBrassMat, tundukGlowMat, trackGeo, 0.29);
  hearthShard.rotation.x = -Math.PI / 2;
  hearthShard.position.set(0.06, 0.14, 0.12);
  palletGroup.add(hearthShard);

  const hearthShardGlow = new THREE.PointLight('#f5b158', 1.15, 2.2, 2);
  hearthShardGlow.position.set(0.08, 0.42, 0.12);
  palletGroup.add(hearthShardGlow);
  group.add(palletGroup);

  // ---- LANDMARK 2: WELL (КОЛОДЕЦ) IN ROOM 25 + HAULABLE SHARD 2 ----
  const wellGroup = new THREE.Group();
  wellGroup.position.set(TASH_WELL_POS.x, 0, TASH_WELL_POS.z);

  const wellOuterR = TASH_WELL_OUTER_RADIUS;
  const wellInnerR = TASH_WELL_OUTER_RADIUS - 0.2;
  const wellCollarOuter = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(wellOuterR, wellOuterR + 0.06, 0.78, 12, 1, true)),
    trimStoneMat
  );
  wellCollarOuter.position.y = 0.39;
  wellGroup.add(wellCollarOuter);

  const wellRimCap = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(wellInnerR, wellOuterR + 0.01, 12)),
    trimStoneMat
  );
  wellRimCap.rotation.x = -Math.PI / 2;
  wellRimCap.position.y = 0.78;
  wellGroup.add(wellRimCap);

  const wellShaftMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#3b4656'),
      map: trackTex(makeTiledTexture(textures.stoneAlbedo, 3.0, 4.0)),
      roughness: 0.96,
      side: THREE.BackSide,
    })
  );
  const wellShaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(wellInnerR, wellInnerR, 3.25, 12, 1, true)),
    wellShaftMat
  );
  wellShaft.position.y = -0.845;
  wellGroup.add(wellShaft);

  const wellWater = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(wellInnerR + 0.01, 16)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#214568'),
        emissive: new THREE.Color('#1c4066'),
        emissiveIntensity: 1.05,
        roughness: 0.14,
        metalness: 0.72,
      })
    )
  );
  wellWater.rotation.x = -Math.PI / 2;
  wellWater.position.y = -2.35;
  wellGroup.add(wellWater);

  // Uncanny second face appearing right beside player's reflection during well_reflection scare
  const wellFaceTex = trackTex(buildWellReflectionFaceTexture());
  const wellFaceMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: wellFaceTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const wellReflectionFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(wellInnerR * 1.9, wellInnerR * 1.9)),
    wellFaceMat
  );
  wellReflectionFace.rotation.x = -Math.PI / 2;
  wellReflectionFace.position.y = -2.28;
  wellGroup.add(wellReflectionFace);

  for (const sz of [-1, 1]) {
    const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 1.48, 0.11)), darkWoodMat);
    post.position.set(0, 1.38, sz * (wellOuterR - 0.04));
    wellGroup.add(post);
  }
  const crossBeam = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.055, 0.055, wellOuterR * 2.1, 10)),
    darkWoodMat
  );
  crossBeam.rotation.x = Math.PI / 2;
  crossBeam.position.set(0, 1.98, 0);
  wellGroup.add(crossBeam);

  // Rope windlass drum rotating when pulling up Shard 2
  const windlass = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.42, 10)),
    darkWoodMat
  );
  windlass.rotation.x = Math.PI / 2;
  windlass.position.set(0, 1.98, 0);
  wellGroup.add(windlass);

  const ropeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7a6345', roughness: 1 }));
  const rope = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 5.6, 6)), ropeMat);
  rope.position.set(0, -0.82, 0);
  wellGroup.add(rope);

  // Well bucket + Tunduk Shard 2 mounted vertically on a haul group hanging straight under the rope
  const wellHaulGroup = new THREE.Group();
  wellHaulGroup.position.set(0, -2.05, 0);
  const wellBucket = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.16, 0.12, 0.24, 10, 1, true)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#543b28', roughness: 0.9, side: THREE.DoubleSide }))
  );
  wellBucket.position.set(0, -0.14, 0);
  wellHaulGroup.add(wellBucket);
  const wellShard = createTundukQuadrantGroup(1, tundukWoodMat, tundukBrassMat, tundukGlowMat, trackGeo, 0.27);
  wellShard.rotation.x = -Math.PI / 2;
  wellShard.position.set(0, 0.02, 0);
  wellHaulGroup.add(wellShard);
  wellGroup.add(wellHaulGroup);

  const wellShardGlint = new THREE.PointLight('#ffd891', 1.8, 3.2, 1.6);
  wellShardGlint.position.set(0, -1.8, 0);
  wellGroup.add(wellShardGlint);

  const wellMoon = new THREE.PointLight('#7da7d8', 5.2, 9.5, 1.3);
  wellMoon.position.set(0, 2.55, 0);
  wellGroup.add(wellMoon);

  const wellFloorTrim = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(wellInnerR, wellOuterR + 0.55, 12)),
    trimStoneMat
  );
  wellFloorTrim.rotation.x = -Math.PI / 2;
  wellFloorTrim.position.y = 0.01;
  wellGroup.add(wellFloorTrim);
  group.add(wellGroup);

  // ---- LANDMARK 3: PIT-ZINDAN (ЯМА-ЗИНДАН) IN ROOM 20 — TRUE DARKNESS + LADDER + SHARD 3 ----
  const pitGroup = new THREE.Group();
  pitGroup.position.set(TASH_PIT_POS.x, 0, TASH_PIT_POS.z);

  const pitDepth = Math.abs(TASH_PIT_FLOOR_Y);
  const pitInner = TASH_PIT_HALF_SIZE - 0.08;
  const pitWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#272d35'),
      map: trackTex(makeTiledTexture(textures.stoneAlbedo, 2.0, 2.4)),
      roughness: 1,
      side: THREE.DoubleSide,
    })
  );
  // 4 inward-facing shaft walls with open top so you can see clearly down from Room 20 and up from the pit floor
  const pitWallGeoNS = trackGeo(new THREE.PlaneGeometry(pitInner * 2, pitDepth));
  const pitNorth = new THREE.Mesh(pitWallGeoNS, pitWallMat);
  pitNorth.position.set(0, -pitDepth / 2, -pitInner);
  const pitSouth = new THREE.Mesh(pitWallGeoNS, pitWallMat);
  pitSouth.position.set(0, -pitDepth / 2, pitInner);
  pitSouth.rotation.y = Math.PI;
  const pitWest = new THREE.Mesh(pitWallGeoNS, pitWallMat);
  pitWest.position.set(-pitInner, -pitDepth / 2, 0);
  pitWest.rotation.y = Math.PI / 2;
  const pitEast = new THREE.Mesh(pitWallGeoNS, pitWallMat);
  pitEast.position.set(pitInner, -pitDepth / 2, 0);
  pitEast.rotation.y = -Math.PI / 2;
  pitGroup.add(pitNorth, pitSouth, pitWest, pitEast);

  // Solid stone floor at bottom of the pit-zindan
  const pitFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(pitInner * 2 + 0.1, 0.2, pitInner * 2 + 0.1)),
    floorStoneMat
  );
  pitFloor.position.y = TASH_PIT_FLOOR_Y - 0.1;
  pitGroup.add(pitFloor);

  // Iron manacle chain anchored to the pit floor
  const manacleRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.11, 0.022, 6, 12)), ironMat);
  manacleRing.position.set(-0.34, TASH_PIT_FLOOR_Y + 0.05, -0.32);
  manacleRing.rotation.x = Math.PI / 2;
  pitGroup.add(manacleRing);

  // Timber & rope climbing ladder mounted inside east pit wall (x = +pitInner - 0.07)
  const ladderX = pitInner - 0.06;
  const ladderH = pitDepth + 0.25;
  for (const lz of [-0.24, 0.24]) {
    const rail = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.022, ladderH, 6)), darkWoodMat);
    rail.position.set(ladderX, -pitDepth / 2 + 0.12, lz);
    pitGroup.add(rail);
  }
  const rungGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 6));
  for (let ry = TASH_PIT_FLOOR_Y + 0.35; ry <= 0.12; ry += 0.34) {
    const rung = new THREE.Mesh(rungGeo, darkWoodMat);
    rung.rotation.x = Math.PI / 2;
    rung.position.set(ladderX, ry, 0);
    pitGroup.add(rung);
  }

  // Heavy timber collar & iron grate bars framing the zindan rim
  const beamThick = 0.18;
  const beamLen = TASH_PIT_HALF_SIZE * 2 + beamThick;
  const sideBeamGeo = trackGeo(new THREE.BoxGeometry(beamLen, 0.22, beamThick));
  for (const sz of [-1, 1]) {
    const b = new THREE.Mesh(sideBeamGeo, darkWoodMat);
    b.position.set(0, 0.11, sz * TASH_PIT_HALF_SIZE);
    pitGroup.add(b);
  }
  const fbBeamGeo = trackGeo(new THREE.BoxGeometry(beamThick, 0.22, TASH_PIT_HALF_SIZE * 2 - beamThick));
  for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(fbBeamGeo, darkWoodMat);
    b.position.set(sx * TASH_PIT_HALF_SIZE, 0.11, 0);
    pitGroup.add(b);
  }
  for (let i = -2; i <= 0; i++) {
    const bar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, pitInner * 2, 6)), ironMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(i * 0.28, 0.12, 0);
    pitGroup.add(bar);
  }

  // Small damp stone slab + Shard 3 waiting in darkness at bottom of pit (zero glow light — flashlight needed!)
  const pitSlab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.12, 0.42)), trimStoneMat);
  pitSlab.position.set(-0.34, TASH_PIT_FLOOR_Y + 0.06, 0.26);
  pitGroup.add(pitSlab);

  const pitShard = createTundukQuadrantGroup(2, tundukWoodMat, tundukBrassMat, tundukGlowMat, trackGeo, 0.29);
  pitShard.rotation.x = -Math.PI / 2;
  pitShard.position.set(-0.34, TASH_PIT_FLOOR_Y + 0.18, 0.26);
  pitGroup.add(pitShard);
  group.add(pitGroup);

  // ---- LANDMARK 4: RANDOM CELL SHARD PEDESTAL (SHARD 1) ----
  const cellShardPedestal = new THREE.Group();
  const stoolTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, 0.08, 0.46)), darkWoodMat);
  stoolTop.position.y = 0.46;
  cellShardPedestal.add(stoolTop);
  const legGeo = trackGeo(new THREE.BoxGeometry(0.07, 0.44, 0.07));
  for (const lx of [-0.21, 0.21]) {
    for (const lz of [-0.17, 0.17]) {
      const leg = new THREE.Mesh(legGeo, darkWoodMat);
      leg.position.set(lx, 0.22, lz);
      cellShardPedestal.add(leg);
    }
  }
  const cellShard = createTundukQuadrantGroup(0, tundukWoodMat, tundukBrassMat, tundukGlowMat, trackGeo, 0.30);
  cellShard.rotation.x = -Math.PI / 2;
  cellShard.position.set(0, 0.525, 0);
  cellShardPedestal.add(cellShard);

  // NOTE: Intentionally NO giveaway beacon PointLight on Shard 1!
  // You must genuinely enter cells and sweep your flashlight to find it.
  group.add(cellShardPedestal);

  // Rich Silk Road / Kyrgyz props filling all 12 cells, halls, alcoves, and corridors
  const props: TashPropsResult = buildTashRabatProps(textures, shirdakTex, enableShadows);
  group.add(props.group);

  // Claw scratch decal + ajar wooden door leaf at Cell 6 threshold for scratched_door scare
  const scratchTex = trackTex(buildClawScratchesTexture());
  const scratchDecalMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: scratchTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const cell6DoorPos = gridToWorld(12, 23);
  const scratchDecal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.15, 1.35)), scratchDecalMat);
  scratchDecal.rotation.x = -Math.PI / 2;
  scratchDecal.position.set(cell6DoorPos.x, 0.025, cell6DoorPos.z - 0.65);
  group.add(scratchDecal);

  const ajarDoorPivot = new THREE.Group();
  ajarDoorPivot.position.set(cell6DoorPos.x - 0.44, 0, cell6DoorPos.z - 0.05);
  const ajarDoorLeaf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 1.52, 0.08)), darkWoodMat);
  ajarDoorLeaf.position.set(0.43, 0.76, 0);
  ajarDoorPivot.add(ajarDoorLeaf);
  ajarDoorPivot.rotation.y = 0.2; // cracked ajar at start so Cell 6 doorway reads passable
  group.add(ajarDoorPivot);

  // ---- LANDMARK 5: ARTICULATED MAIN DOUBLE DOOR WITH 4-PART TUNDUK SOCKET + DAWN SKY ----
  const doorGroup = new THREE.Group();
  doorGroup.position.set(TASH_MAIN_DOOR_POS.x, 0, TASH_MAIN_DOOR_POS.z + 0.02);

  // Stone portal frame + flanking masonry piers sealing row 35 around the openable double door!
  const frameJambGeo = trackGeo(new THREE.BoxGeometry(0.36, 3.35, 0.56));
  for (const sx of [-1, 1]) {
    const fj = new THREE.Mesh(frameJambGeo, trimStoneMat);
    fj.position.set(sx * 1.32, 1.675, 0.14);
    doorGroup.add(fj);
  }
  const flankPierGeo = trackGeo(new THREE.BoxGeometry(0.86, WATER_TIGHT_WALL_HEIGHT, 1.38));
  for (const sx of [-1, 1]) {
    const pier = new THREE.Mesh(flankPierGeo, stoneWallMat);
    pier.position.set(sx * 1.68, WATER_TIGHT_WALL_HEIGHT / 2, 0.64);
    doorGroup.add(pier);
  }
  const frameTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.04, 0.65, 0.58)), trimStoneMat);
  frameTop.position.set(0, 3.07, 0.14);
  doorGroup.add(frameTop);
  const topSpandrel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.7, WATER_TIGHT_WALL_HEIGHT - 2.75, 1.36)),
    stoneWallMat
  );
  topSpandrel.position.set(0, 2.75 + (WATER_TIGHT_WALL_HEIGHT - 2.75) / 2, 0.64);
  doorGroup.add(topSpandrel);

  // Exterior alpine dawn backdrop recessed cleanly beyond the door portal (visible as doors open!)
  const dawnTex = trackTex(buildDawnBackdropTexture());
  const dawnBackdropMat = trackMat(
    new THREE.MeshBasicMaterial({ map: dawnTex, color: new THREE.Color('#ffe2b8') })
  );
  const dawnBackdrop = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5.6, 4.4)), dawnBackdropMat);
  dawnBackdrop.rotation.y = Math.PI;
  dawnBackdrop.position.set(0, 1.75, 2.8);
  doorGroup.add(dawnBackdrop);

  // Stone threshold runway leading outward into the dawn light
  const exitThreshold = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.14, 3.0)), floorStoneMat);
  exitThreshold.position.set(0, -0.07, 1.4);
  doorGroup.add(exitThreshold);

  // Articulated Left & Right Oak Door Leaves (pivot at outer jambs, swinging outward +Z!)
  const leafW = 1.15;
  const leafH = 2.75;
  const leafGeo = trackGeo(new THREE.BoxGeometry(leafW, leafH, 0.22));
  const strapGeo = trackGeo(new THREE.BoxGeometry(leafW - 0.08, 0.08, 0.05));

  const doorLeftPivot = new THREE.Group();
  doorLeftPivot.position.set(-leafW, 0, 0);
  const leftLeaf = new THREE.Mesh(leafGeo, darkWoodMat);
  leftLeaf.position.set(leafW / 2, leafH / 2, 0);
  doorLeftPivot.add(leftLeaf);
  for (const iy of [0.58, 1.38, 2.18]) {
    const strap = new THREE.Mesh(strapGeo, ironMat);
    strap.position.set(leafW / 2, iy, -0.13);
    doorLeftPivot.add(strap);
  }
  doorGroup.add(doorLeftPivot);

  const doorRightPivot = new THREE.Group();
  doorRightPivot.position.set(leafW, 0, 0);
  const rightLeaf = new THREE.Mesh(leafGeo, darkWoodMat);
  rightLeaf.position.set(-leafW / 2, leafH / 2, 0);
  doorRightPivot.add(rightLeaf);
  for (const iy of [0.58, 1.38, 2.18]) {
    const strap = new THREE.Mesh(strapGeo, ironMat);
    strap.position.set(-leafW / 2, iy, -0.13);
    doorRightPivot.add(strap);
  }
  doorGroup.add(doorRightPivot);

  // Central Tunduk circular socket mounted on the door portal face (fades/swings gracefully with dawn!)
  const socketGroup = new THREE.Group();
  socketGroup.position.set(0, 1.62, -0.17);
  // Orient facing North (-Z) toward the player inside the vestibule
  socketGroup.rotation.y = Math.PI;

  const socketRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.4, 0.055, 10, 28)), ironMat);
  socketGroup.add(socketRing);

  const mainDoorSocketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#14171c'),
      emissive: new THREE.Color('#ffb259'),
      emissiveIntensity: 0,
      roughness: 0.9,
      metalness: 0.25,
    })
  );
  const mainDoorSocket = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.38, 24)), mainDoorSocketMat);
  mainDoorSocket.position.z = -0.01;
  socketGroup.add(mainDoorSocket);

  // Subtle 3x3 chamgarak shadow relief grooves rotated 45° to match the Kyrgyz flag Tunduk
  const grooveGroup = new THREE.Group();
  grooveGroup.rotation.z = Math.PI / 4;
  const grooveGeoH = trackGeo(new THREE.BoxGeometry(0.72, 0.014, 0.016));
  const grooveGeoV = trackGeo(new THREE.BoxGeometry(0.014, 0.72, 0.016));
  for (const offset of [-0.048, 0, 0.048]) {
    const gh = new THREE.Mesh(grooveGeoH, ironMat);
    gh.position.set(0, offset, 0.005);
    grooveGroup.add(gh);
    const gv = new THREE.Mesh(grooveGeoV, ironMat);
    gv.position.set(offset, 0, 0.005);
    grooveGroup.add(gv);
  }
  socketGroup.add(grooveGroup);

  // The 4 actual Tunduk quadrants mounted inside the socket (hidden until inserted!)
  const doorSocketShards: Record<TundukShardId, THREE.Group> = {
    cell: createTundukQuadrantGroup(0, tundukWoodMat, tundukBrassMat, tundukGlowMat, trackGeo, 0.34),
    well: createTundukQuadrantGroup(1, tundukWoodMat, tundukBrassMat, tundukGlowMat, trackGeo, 0.34),
    pit: createTundukQuadrantGroup(2, tundukWoodMat, tundukBrassMat, tundukGlowMat, trackGeo, 0.34),
    hearth: createTundukQuadrantGroup(3, tundukWoodMat, tundukBrassMat, tundukGlowMat, trackGeo, 0.34),
  };
  for (const id of TUNDUK_SHARD_ORDER) {
    doorSocketShards[id].position.z = 0.032;
    doorSocketShards[id].visible = false;
    socketGroup.add(doorSocketShards[id]);
  }
  doorGroup.add(socketGroup);

  // Volumetric dawn sunbeam shaft pouring inward when all 4 shards complete the Tunduk!
  const dawnBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffd386'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const dawnBeam = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.38, 1.9, 5.8, 24, 1, true)),
    dawnBeamMat
  );
  dawnBeam.rotation.x = Math.PI / 2;
  dawnBeam.position.set(0, 1.55, -2.95);
  dawnBeam.visible = false;
  doorGroup.add(dawnBeam);

  const dawnLight = new THREE.PointLight('#ffcb77', 0, 16, 1.15);
  dawnLight.position.set(0, 1.8, -0.7);
  doorGroup.add(dawnLight);

  group.add(doorGroup);

  // ---- 5 SEQUENTIAL CORRIDOR OIL SCONCES (for approaching lamps_blackout scare!) ----
  const sconces: TashRabatSconce[] = [];
  const sconcePlacements = [
    { col: 16, row: 15, dx: -0.58 },
    { col: 18, row: 18, dx: 0.58 },
    { col: 16, row: 22, dx: -0.58 },
    { col: 18, row: 26, dx: 0.58 },
    { col: 16, row: 30, dx: -0.58 },
  ];
  const flameMat = trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffae4a') }));
  const sconceBracketGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.07, 0.14));
  const sconceCupGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.04, 0.06, 8));
  const sconceFlameGeo = trackGeo(new THREE.ConeGeometry(0.036, 0.12, 8));

  sconcePlacements.forEach((sp, idx) => {
    const pos = gridToWorld(sp.col, sp.row);
    const bracket = new THREE.Mesh(sconceBracketGeo, ironMat);
    bracket.position.set(pos.x + sp.dx, 1.95, pos.z);
    group.add(bracket);

    const cup = new THREE.Mesh(sconceCupGeo, ironMat);
    cup.position.set(pos.x + sp.dx * 0.88, 2.0, pos.z);
    group.add(cup);

    const flame = new THREE.Mesh(sconceFlameGeo, flameMat);
    flame.position.set(pos.x + sp.dx * 0.88, 2.085, pos.z);
    group.add(flame);

    const baseIntensity = 3.8;
    const light = new THREE.PointLight('#ff963f', baseIntensity, 9.2, 1.55);
    light.position.set(pos.x + sp.dx * 0.56, 2.12, pos.z);
    group.add(light);

    sconces.push({ light, flame, baseIntensity, phase: idx * 1.9 });
  });
  let sconceLitMask = sconces.map(() => true);

  // ---- ATMOSPHERIC DUST MOTES ----
  const dustCount = 180;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const inHall = i < 95;
    if (inHall) {
      dustPositions[i * 3] = hall15Center.x + (Math.random() - 0.5) * (hall15W - 0.8);
      dustPositions[i * 3 + 1] = 0.6 + Math.random() * 6.5;
      dustPositions[i * 3 + 2] = hall15Center.z + (Math.random() - 0.5) * (hall15D - 0.8);
    } else {
      dustPositions[i * 3] = hall15Center.x + (Math.random() - 0.5) * 3.4;
      dustPositions[i * 3 + 1] = 0.5 + Math.random() * 2.8;
      dustPositions[i * 3 + 2] = 6 + Math.random() * 19;
    }
  }
  const dustGeo = trackGeo(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    trackMat(
      new THREE.PointsMaterial({
        color: new THREE.Color('#b6cce6'),
        size: 0.055,
        map: textures.glowSprite,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    )
  );
  group.add(dustPoints);

  // ---- HIDING WARDROBES (ТАЙНИКИ) IN CELLS 1-12 (ZERO in galleries 17/24!) ----
  const hidingDoorRefs = new Map<string, { left: THREE.Group; right: THREE.Group }>();
  const wardrobeBackGeo = trackGeo(new THREE.BoxGeometry(0.88, 1.98, 0.06));
  const wardrobeSideGeo = trackGeo(new THREE.BoxGeometry(0.06, 1.98, 0.64));
  const wardrobeCapGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.08, 0.70));
  const wardrobeSlatGeo = trackGeo(new THREE.BoxGeometry(0.39, 0.14, 0.036));
  const wardrobeStileGeo = trackGeo(new THREE.BoxGeometry(0.065, 1.88, 0.045));
  const wardrobeHandleGeo = trackGeo(new THREE.BoxGeometry(0.025, 0.12, 0.045));
  const darkInteriorMat = trackMat(new THREE.MeshStandardMaterial({ color: '#0d0b0a', roughness: 1 }));
  const wardrobeTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#472c1e',
      map: textures.woodAlbedo,
      roughness: 0.88,
      metalness: 0.04,
    })
  );

  for (const spot of TASH_HIDING_SPOTS) {
    const wg = new THREE.Group();
    wg.position.set(spot.x, 0, spot.z);
    wg.rotation.y = spot.meshRotY;

    const back = new THREE.Mesh(wardrobeBackGeo, darkInteriorMat);
    back.position.set(0, 0.99, -0.31);
    wg.add(back);
    for (const sx of [-0.41, 0.41]) {
      const side = new THREE.Mesh(wardrobeSideGeo, darkWoodMat);
      side.position.set(sx, 0.99, 0);
      side.castShadow = enableShadows;
      side.receiveShadow = enableShadows;
      wg.add(side);
    }
    const top = new THREE.Mesh(wardrobeCapGeo, wardrobeTrimMat);
    top.position.set(0, 2.0, 0.01);
    wg.add(top);
    const bot = new THREE.Mesh(wardrobeCapGeo, wardrobeTrimMat);
    bot.position.set(0, 0.04, 0.01);
    wg.add(bot);

    // Subtle slatted wooden double doors with a narrow horizontal peek-slit across eye level!
    const buildSlattedLeaf = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.4, 0.99, 0.3);
      const innerSign = -side;
      const outerStile = new THREE.Mesh(wardrobeStileGeo, wardrobeTrimMat);
      outerStile.position.set(innerSign * 0.03, 0, 0);
      pivot.add(outerStile);
      const innerStile = new THREE.Mesh(wardrobeStileGeo, wardrobeTrimMat);
      innerStile.position.set(innerSign * 0.36, 0, 0);
      pivot.add(innerStile);

      // Slats below and above eye-height gap (gap leaves eerie visibility peering outward)
      const slatYs = [-0.82, -0.64, -0.46, -0.28, -0.1, 0.08, 0.62, 0.8];
      for (const sy of slatYs) {
        const slat = new THREE.Mesh(wardrobeSlatGeo, darkWoodMat);
        slat.position.set(innerSign * 0.195, sy, 0);
        pivot.add(slat);
      }
      const handle = new THREE.Mesh(wardrobeHandleGeo, ironMat);
      handle.position.set(innerSign * 0.33, -0.02, 0.035);
      pivot.add(handle);
      wg.add(pivot);
      return pivot;
    };

    const leftDoor = buildSlattedLeaf(-1);
    const rightDoor = buildSlattedLeaf(1);
    hidingDoorRefs.set(spot.id, { left: leftDoor, right: rightDoor });
    group.add(wg);
  }

  const worldShards: Record<TundukShardId, THREE.Group> = {
    cell: cellShard,
    well: wellShard,
    pit: pitShard,
    hearth: hearthShard,
  };

  const setCellShardPosition = (spot: CellShardSpot) => {
    cellShardPedestal.position.set(spot.x, 0, spot.z);
  };

  const setShardStates = (
    statuses: Record<TundukShardId, 'world' | 'carried' | 'inserted'>,
    wellPullProgress: number,
    doorOpenProgress: number,
    dawnIntensity: number,
    showPalletHearthShard = false
  ) => {
    cellShard.visible = statuses.cell === 'world';

    wellHaulGroup.visible = statuses.well === 'world';
    const pullY = -2.05 + wellPullProgress * 2.98; // rises smoothly from water to rim top (0.93)
    wellHaulGroup.position.y = pullY;
    wellShardGlint.position.y = pullY + 0.25;
    wellShardGlint.intensity = statuses.well === 'world' ? 1.8 + wellPullProgress * 1.4 : 0;
    const ropeLen = Math.max(0.95, 1.98 - (pullY - 0.02));
    rope.scale.y = ropeLen / 5.6;
    rope.position.y = 1.98 - ropeLen / 2;
    windlass.rotation.y = wellPullProgress * Math.PI * 5;

    pitShard.visible = statuses.pit === 'world';

    hearthShard.visible = showPalletHearthShard && statuses.hearth === 'world';
    hearthShardGlow.intensity = showPalletHearthShard && statuses.hearth === 'world' ? 0.85 : 0;

    for (const id of TUNDUK_SHARD_ORDER) {
      doorSocketShards[id].visible = statuses[id] === 'inserted';
    }

    // Smoothly swing double oak doors OUTWARD (+Z) toward the alpine dawn sky
    const openAngle = doorOpenProgress * (Math.PI * 0.56);
    doorLeftPivot.rotation.y = -openAngle;
    doorRightPivot.rotation.y = openAngle;
    socketGroup.visible = doorOpenProgress < 0.2;

    mainDoorSocketMat.emissiveIntensity = dawnIntensity * 2.8;
    dawnBeam.visible = dawnIntensity > 0.02;
    dawnBeamMat.opacity = dawnIntensity * 0.16;
    dawnLight.intensity = dawnIntensity * 28.0;
  };

  const update = (elapsed: number) => {
    const flicker =
      Math.sin(elapsed * 6.2) * 0.6 + Math.sin(elapsed * 11.7) * 0.32 + Math.cos(elapsed * 3.1) * 0.25;
    hearthLight.intensity = 10.5 + flicker * 1.45;

    for (let i = 0; i < sconces.length; i++) {
      const s = sconces[i];
      if (!sconceLitMask[i]) {
        s.light.intensity = 0;
        s.flame.visible = false;
        continue;
      }
      s.flame.visible = true;
      const sf = Math.sin(elapsed * 7.8 + s.phase) * 0.28 + Math.sin(elapsed * 13.4 + s.phase) * 0.16;
      s.light.intensity = s.baseIntensity + sf;
      s.flame.scale.set(0.92 + sf * 0.15, 1.55 + sf * 0.35, 0.92 + sf * 0.15);
    }

    const eArr = hearthEmbers.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < emberCount; i++) {
      eArr[i * 3 + 1] += 0.012;
      eArr[i * 3] += Math.sin(elapsed * 1.8 + i) * 0.002;
      if (eArr[i * 3 + 1] > 2.35) {
        eArr[i * 3 + 1] = 0.42;
        eArr[i * 3] = (Math.random() - 0.5) * 0.52;
        eArr[i * 3 + 2] = (Math.random() - 0.5) * 0.52;
      }
    }
    hearthEmbers.geometry.attributes.position.needsUpdate = true;

    const dArr = dustPoints.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < dustCount; i++) {
      dArr[i * 3 + 1] += Math.sin(elapsed * 0.4 + i) * 0.0012;
      dArr[i * 3] += Math.cos(elapsed * 0.25 + i * 0.7) * 0.0008;
    }
    dustPoints.geometry.attributes.position.needsUpdate = true;
  };

  const dispose = () => {
    props.dispose();
    ownedGeos.forEach((g) => g.dispose());
    ownedMats.forEach((m) => m.dispose());
    ownedTex.forEach((t) => t.dispose());
  };

  const setHidingDoorOpen = (spotId: string, openAmount: number) => {
    const pair = hidingDoorRefs.get(spotId);
    if (!pair) return;
    const ang = Math.max(0, Math.min(1, openAmount)) * 1.35;
    pair.left.rotation.y = -ang;
    pair.right.rotation.y = ang;
  };

  const setSconceBlackoutProgress = (progress: number, active: boolean) => {
    if (!active) {
      sconceLitMask = sconces.map(() => true);
      return;
    }
    const snuffedCount = Math.floor(progress * (sconces.length + 0.5));
    sconceLitMask = sconces.map((_, i) => i >= snuffedCount);
  };

  const setWellSecondFaceOpacity = (opacity: number) => {
    wellFaceMat.opacity = Math.max(0, Math.min(1, opacity));
    wellReflectionFace.visible = wellFaceMat.opacity > 0.01;
  };

  const setBeshikRocking = (active: boolean, elapsed: number) => {
    props.beshik.rotation.z = active ? Math.sin(elapsed * 2.8) * 0.14 : 0;
  };

  const setTravelersVisible = (count: number) => {
    const clamped = Math.max(0, Math.min(props.travelerBundles.length, count));
    props.travelerBundles.forEach((b, i) => {
      b.visible = i < clamped;
    });
  };

  const setScratchMarksVisible = (visible: boolean) => {
    scratchDecalMat.opacity = visible ? 0.92 : 0;
    ajarDoorPivot.rotation.y = visible ? 1.32 : 0.2;
  };

  return {
    group,
    hearthLight,
    hearthEmbers,
    dustPoints,
    sconces,
    mainDoorSocket,
    cellShardPedestal,
    worldShards,
    doorSocketShards,
    setCellShardPosition,
    setShardStates,
    setHidingDoorOpen,
    setSconceBlackoutProgress,
    setWellSecondFaceOpacity,
    setBeshikRocking,
    setTravelersVisible,
    setScratchMarksVisible,
    update,
    dispose,
  };
}
