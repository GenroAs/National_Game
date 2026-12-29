import * as THREE from 'three';
import {
  TASH_CELL,
  TASH_COLS,
  TASH_DOORWAYS,
  TASH_GRID,
  TASH_HEARTH_POS,
  TASH_HEARTH_RADIUS,
  TASH_LOW_ARCH_HEIGHT,
  TASH_MAIN_DOOR_POS,
  TASH_PIT_HALF_SIZE,
  TASH_PIT_POS,
  TASH_ROOMS,
  TASH_ROWS,
  TASH_STD_ARCH_HEIGHT,
  TASH_WALL_HEIGHT,
  TASH_WELL_OUTER_RADIUS,
  TASH_WELL_POS,
  TashFloorType,
  getRoomCenterWorld,
  gridToWorld,
  isCellWalkable,
} from './tashRabatMap';
import { BuranaTexturePack } from './textures';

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
  update: (elapsed: number) => void;
  dispose: () => void;
}

function makeTiledTexture(base: THREE.Texture, rx: number, ry: number): THREE.Texture {
  const clone = base.image instanceof HTMLCanvasElement
    ? new THREE.CanvasTexture(base.image)
    : base.clone();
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

  // Dark weathered slate mortar base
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
      // Subtle top highlight chisel edge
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

function isInsideOpeningFootprint(
  wx: number,
  wz: number,
  centerX: number,
  centerZ: number,
  radius: number
): boolean {
  return Math.hypot(wx - centerX, wz - centerZ) < radius * 0.92;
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

  // Synchronous procedural ancient slate/granite stone masonry (zero async image warnings!)
  const slateWallTex = buildSlateWallTextures();
  trackTex(slateWallTex.albedo);
  trackTex(slateWallTex.bump);
  const wallColorTex = trackTex(makeTiledTexture(slateWallTex.albedo, 1.0, 1.8));
  const wallBumpTex = trackTex(makeTiledTexture(slateWallTex.bump, 1.0, 1.8));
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
      map: trackTex(makeTiledTexture(textures.stoneAlbedo, 0.8, 0.8)),
      bumpMap: useBumpMaps ? trackTex(makeTiledTexture(textures.stoneBump, 0.8, 0.8)) : null,
      bumpScale: 0.05,
      roughness: 0.96,
      metalness: 0.03,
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
      side: THREE.BackSide,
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

  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2d3138'),
      roughness: 0.56,
      metalness: 0.78,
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

  // Rooms that get real domes (omit flat ceiling slabs under dome crown where open)
  const domedRoomIds = new Set(TASH_ROOMS.filter((r) => r.dome).map((r) => r.id));

  for (let r = 0; r < TASH_ROWS; r++) {
    for (let c = 0; c < TASH_COLS; c++) {
      const cell = TASH_GRID[r][c];
      const { x, z } = gridToWorld(c, r);

      if (!cell.walkable) {
        // Cull deep buried wall blocks surrounded by non-walkable cells on all 4 cardinal sides
        const touchesOpen =
          isCellWalkable(c + 1, r) ||
          isCellWalkable(c - 1, r) ||
          isCellWalkable(c, r + 1) ||
          isCellWalkable(c, r - 1);
        if (!touchesOpen) continue;

        dummy.position.set(x, TASH_WALL_HEIGHT / 2, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wallMatrices.push(dummy.matrix.clone());

        // Raised wall stone molding near floor to anchor silhouettes visually
        dummy.position.set(x, 0.14, z);
        dummy.scale.set(1.03, 1, 1.03);
        dummy.updateMatrix();
        wallCapMatrices.push(dummy.matrix.clone());
        continue;
      }

      // Skip floor directly inside pit-zindan opening (20) so player sees down into the shaft!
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

      // Flat ceiling slab (skip domed rooms' main span so you look up directly into real stone domes)
      if (!cell.isDoorway && (!cell.roomId || !domedRoomIds.has(cell.roomId))) {
        const ceilY = Math.max(cell.ceilingHeight, 2.75);
        dummy.position.set(x, ceilY + 0.12, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ceilingMatrices.push(dummy.matrix.clone());
      }
    }
  }

  // Thick exterior parapet extension for Hall 15 so upper walls rise cleanly to the drum at 4.8m
  const hall15 = TASH_ROOMS.find((rm) => rm.id === 'hall_15')!;
  const hall15Center = getRoomCenterWorld('hall_15');
  const hall15W = (hall15.maxCol - hall15.minCol + 1) * TASH_CELL;
  const hall15D = (hall15.maxRow - hall15.minRow + 1) * TASH_CELL;

  const upperWallExtra = TASH_WALL_HEIGHT;
  const highWallH = 4.95 - upperWallExtra + 0.4;
  const highWallGeo = trackGeo(new THREE.BoxGeometry(hall15W + 0.5, highWallH, 0.45));
  const highWallSideGeo = trackGeo(new THREE.BoxGeometry(0.45, highWallH, hall15D + 0.5));
  const northCap = new THREE.Mesh(highWallGeo, stoneWallMat);
  northCap.position.set(hall15Center.x, upperWallExtra + highWallH / 2 - 0.15, hall15Center.z - hall15D / 2 - 0.1);
  const southCap = new THREE.Mesh(highWallGeo, stoneWallMat);
  southCap.position.set(hall15Center.x, upperWallExtra + highWallH / 2 - 0.15, hall15Center.z + hall15D / 2 + 0.1);
  const westCap = new THREE.Mesh(highWallSideGeo, stoneWallMat);
  westCap.position.set(hall15Center.x - hall15W / 2 - 0.1, upperWallExtra + highWallH / 2 - 0.15, hall15Center.z);
  const eastCap = new THREE.Mesh(highWallSideGeo, stoneWallMat);
  eastCap.position.set(hall15Center.x + hall15W / 2 + 0.1, upperWallExtra + highWallH / 2 - 0.15, hall15Center.z);
  group.add(northCap, southCap, westCap, eastCap);

  // Build doorway lintels & side jambs for every blueprint doorway (low doorways hang clearly to 1.56m!)
  for (const door of TASH_DOORWAYS) {
    const { x, z } = gridToWorld(door.col, door.row);
    const clearH = door.low ? TASH_LOW_ARCH_HEIGHT : TASH_STD_ARCH_HEIGHT;
    const lintelH = Math.max(0.45, TASH_WALL_HEIGHT - clearH + 0.15);

    dummy.position.set(x, clearH + lintelH / 2, z);
    dummy.rotation.set(0, door.axis === 'x' ? Math.PI / 2 : 0, 0);
    dummy.scale.set(1, lintelH, 1);
    dummy.updateMatrix();
    lintelMatrices.push(dummy.matrix.clone());

    // Side stone jamb pillars narrowing the archway visually
    const sideOffset = TASH_CELL * 0.43;
    for (const sign of [-1, 1]) {
      if (door.axis === 'x') {
        dummy.position.set(x, clearH / 2, z + sign * sideOffset);
      } else {
        dummy.position.set(x + sign * sideOffset, clearH / 2, z);
      }
      dummy.rotation.set(0, door.axis === 'x' ? Math.PI / 2 : 0, 0);
      dummy.scale.set(1, clearH / TASH_LOW_ARCH_HEIGHT, 1);
      dummy.updateMatrix();
      jambMatrices.push(dummy.matrix.clone());
    }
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
    group.add(mesh);
  });

  // Instantiate walls + plinths
  const wallGeo = trackGeo(new THREE.BoxGeometry(TASH_CELL, TASH_WALL_HEIGHT, TASH_CELL));
  const wallMesh = new THREE.InstancedMesh(wallGeo, stoneWallMat, wallMatrices.length);
  wallMesh.receiveShadow = enableShadows;
  wallMesh.castShadow = enableShadows;
  wallMatrices.forEach((m, i) => wallMesh.setMatrixAt(i, m));
  wallMesh.instanceMatrix.needsUpdate = true;
  group.add(wallMesh);

  const plinthGeo = trackGeo(new THREE.BoxGeometry(TASH_CELL, 0.28, TASH_CELL));
  const plinthMesh = new THREE.InstancedMesh(plinthGeo, trimStoneMat, wallCapMatrices.length);
  plinthMesh.receiveShadow = enableShadows;
  wallCapMatrices.forEach((m, i) => plinthMesh.setMatrixAt(i, m));
  plinthMesh.instanceMatrix.needsUpdate = true;
  group.add(plinthMesh);

  // Instantiate flat ceilings
  const ceilGeo = trackGeo(new THREE.BoxGeometry(TASH_CELL + 0.04, 0.24, TASH_CELL + 0.04));
  const ceilMesh = new THREE.InstancedMesh(ceilGeo, ceilingStoneMat, ceilingMatrices.length);
  ceilingMatrices.forEach((m, i) => ceilMesh.setMatrixAt(i, m));
  ceilMesh.instanceMatrix.needsUpdate = true;
  group.add(ceilMesh);

  // Instantiate doorway lintels & jambs
  const lintelGeo = trackGeo(new THREE.BoxGeometry(TASH_CELL + 0.06, 1.0, TASH_CELL * 0.96));
  const lintelMesh = new THREE.InstancedMesh(lintelGeo, trimStoneMat, lintelMatrices.length);
  lintelMesh.receiveShadow = enableShadows;
  lintelMatrices.forEach((m, i) => lintelMesh.setMatrixAt(i, m));
  lintelMesh.instanceMatrix.needsUpdate = true;
  group.add(lintelMesh);

  const jambGeo = trackGeo(new THREE.BoxGeometry(0.19, TASH_LOW_ARCH_HEIGHT, TASH_CELL * 0.98));
  const jambMesh = new THREE.InstancedMesh(jambGeo, trimStoneMat, jambMatrices.length);
  jambMesh.receiveShadow = enableShadows;
  jambMatrices.forEach((m, i) => jambMesh.setMatrixAt(i, m));
  jambMesh.instanceMatrix.needsUpdate = true;
  group.add(jambMesh);

  // Outer black void floor plane far underneath to guarantee zero sky leaks around well/pit edges
  const abyssPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(80, 80)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x03050a }))
  );
  abyssPlane.rotation.x = -Math.PI / 2;
  abyssPlane.position.y = -4.6;
  group.add(abyssPlane);

  // ---- REAL 3D STONE DOMES ----
  // 1) Grand Dome over Hall 15 with Oculus & Moonlight Shaft
  const dome15Geo = trackGeo(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.49));
  const dome15 = new THREE.Mesh(dome15Geo, domeStoneMat);
  dome15.scale.set(hall15W * 0.56, 3.85, hall15D * 0.57);
  dome15.position.set(hall15Center.x, 4.75, hall15Center.z);
  group.add(dome15);

  // Stone corner squinches/drum ring at base of Hall 15 dome
  const drumRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(hall15W * 0.48, 0.28, 10, 28)),
    trimStoneMat
  );
  drumRing.rotation.x = Math.PI / 2;
  drumRing.scale.set(1, hall15D / hall15W, 1);
  drumRing.position.set(hall15Center.x, 4.82, hall15Center.z);
  group.add(drumRing);

  // Oculus skylight disc at peak of Dome 15 (cold moonlight source)
  const oculusDisc = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(1.15, 24)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#7ca3d4'),
        side: THREE.DoubleSide,
      })
    )
  );
  oculusDisc.rotation.x = Math.PI / 2;
  oculusDisc.position.set(hall15Center.x, 8.48, hall15Center.z);
  group.add(oculusDisc);

  const oculusRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.18, 0.16, 8, 24)),
    trimStoneMat
  );
  oculusRim.rotation.x = Math.PI / 2;
  oculusRim.position.set(hall15Center.x, 8.42, hall15Center.z);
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
  const moonBeam = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 3.05, 8.3, 24, 1, true)), moonBeamMat);
  moonBeam.position.set(hall15Center.x, 4.3, hall15Center.z);
  group.add(moonBeam);

  // 2) Smaller vaulted domes over cells 1-12, halls 13-14, side alcoves, and well 25
  const smallDomeGeo = trackGeo(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52));
  for (const room of TASH_ROOMS) {
    if (!room.dome || room.id === 'hall_15') continue;
    const rc = getRoomCenterWorld(room.id);
    const w = (room.maxCol - room.minCol + 1) * TASH_CELL;
    const d = (room.maxRow - room.minRow + 1) * TASH_CELL;

    // Cover corners outside the dome ellipse with dark stone soffits so zero sky peeks through
    const soffit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w + 0.3, 0.22, d + 0.3)),
      ceilingStoneMat
    );
    soffit.position.set(rc.x, room.ceilingHeight + 1.55, rc.z);
    group.add(soffit);

    const cup = new THREE.Mesh(smallDomeGeo, domeStoneMat);
    const rise = room.id === 'hall_14' || room.id === 'hall_13' ? 1.55 : 1.15;
    cup.scale.set(w * 0.68, rise, d * 0.68);
    cup.position.set(rc.x, room.ceilingHeight - 0.05, rc.z);
    group.add(cup);
  }

  // ---- LANDMARK 1: CENTRAL HEARTH (очаг) IN ROOM 15 ----
  const hearthGroup = new THREE.Group();
  hearthGroup.position.set(TASH_HEARTH_POS.x, 0, TASH_HEARTH_POS.z);

  // Faceted rough-cut stone hearth ring (12-sided medieval masonry)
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

  // Sculpted glowing ember coals & blackened stones (replaces flat bright orange disc)
  const coalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1d1816', roughness: 0.98 })
  );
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
    const coal = new THREE.Mesh(
      coalGeo,
      i < 6 ? hotCoalMat : i < 12 ? deepEmberMat : coalMat
    );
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

  // Rising glowing hearth sparks/embers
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

  // Subtle moonlight pointlight descending inside Dome 15 to sculpt the stone vaults
  const domeMoonLight = new THREE.PointLight('#90b8ec', 9.2, 16, 1.2);
  domeMoonLight.position.set(hall15Center.x, 7.0, hall15Center.z);
  group.add(domeMoonLight);

  // ---- LANDMARK 2: WELL (КОЛОДЕЦ) IN ROOM 25 ----
  const wellGroup = new THREE.Group();
  wellGroup.position.set(TASH_WELL_POS.x, 0, TASH_WELL_POS.z);

  // Rough-cut faceted stone masonry well curb (12-sided stone collar + thick flat rim)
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

  // Inner shaft stone lining rising flush to the rim cap (zero floor-tile seam peeking through)
  const wellShaftMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#3b4656'),
      map: trackTex(makeTiledTexture(textures.stoneAlbedo, 3.0, 4.0)),
      roughness: 0.96,
      side: THREE.BackSide,
    })
  );
  const wellShaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(wellInnerR, wellInnerR, 4.7, 12, 1, true)),
    wellShaftMat
  );
  wellShaft.position.y = -1.57;
  wellGroup.add(wellShaft);

  const wellWater = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(wellInnerR + 0.01, 16)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#19344e'),
        emissive: new THREE.Color('#14304f'),
        emissiveIntensity: 0.85,
        roughness: 0.14,
        metalness: 0.72,
      })
    )
  );
  wellWater.rotation.x = -Math.PI / 2;
  wellWater.position.y = -3.85;
  wellGroup.add(wellWater);

  // Timber posts positioned North/South so approaching from East doorway has a CLEAR unobstructed view down the well!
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

  // Hanging weathered rope descending slightly into the well shaft
  const rope = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 2.35, 6)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#7a6345', roughness: 1 }))
  );
  rope.position.set(0, 0.82, 0);
  wellGroup.add(rope);

  // Faint moonlight oculus above Well 25 illuminating the stone rim & deep water shimmer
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

  // ---- LANDMARK 3: PIT-ZINDAN (ЯМА-ЗИНДАН) IN ROOM 20 ----
  const pitGroup = new THREE.Group();
  pitGroup.position.set(TASH_PIT_POS.x, 0, TASH_PIT_POS.z);

  const pitDepth = 3.6;
  const pitInner = TASH_PIT_HALF_SIZE - 0.08;
  const pitWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2c323b'),
      map: trackTex(makeTiledTexture(textures.stoneAlbedo, 2.0, 2.4)),
      roughness: 1,
      side: THREE.BackSide,
    })
  );
  const pitShaft = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(pitInner * 2, pitDepth, pitInner * 2)),
    pitWallMat
  );
  pitShaft.position.y = -pitDepth / 2;
  pitGroup.add(pitShaft);

  // Heavy timber collar & iron grate edge framing the zindan pit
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
  // Half-open rusty iron grate bars over corner of pit
  for (let i = -2; i <= 0; i++) {
    const bar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, pitInner * 2, 6)), ironMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(i * 0.28, 0.12, 0);
    pitGroup.add(bar);
  }
  group.add(pitGroup);

  // ---- LANDMARK 4: CLOSED MAIN DOOR WITH EMPTY TUNDUK SOCKET ----
  const doorGroup = new THREE.Group();
  doorGroup.position.set(TASH_MAIN_DOOR_POS.x, 0, TASH_MAIN_DOOR_POS.z + 0.02);

  // Heavy double oak door leaves
  const doorSlab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.35, 2.75, 0.24)), darkWoodMat);
  doorSlab.position.set(0, 1.375, 0);
  doorGroup.add(doorSlab);

  // Stone portal frame around the main entrance
  const frameJambGeo = trackGeo(new THREE.BoxGeometry(0.32, 3.05, 0.36));
  for (const sx of [-1, 1]) {
    const fj = new THREE.Mesh(frameJambGeo, trimStoneMat);
    fj.position.set(sx * 1.3, 1.52, -0.06);
    doorGroup.add(fj);
  }
  const frameTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.96, 0.42, 0.38)), trimStoneMat);
  frameTop.position.set(0, 2.95, -0.06);
  doorGroup.add(frameTop);

  // Iron reinforcing straps
  for (const iy of [0.58, 1.38, 2.18]) {
    const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.26, 0.08, 0.05)), ironMat);
    strap.position.set(0, iy, -0.14);
    doorGroup.add(strap);
  }

  // Empty circular recessed Tunduk socket (ready for Part 2!)
  const socketRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.38, 0.055, 10, 24)),
    ironMat
  );
  socketRing.position.set(0, 1.62, -0.15);
  doorGroup.add(socketRing);

  const mainDoorSocket = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.36, 24)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.92, metalness: 0.3 }))
  );
  mainDoorSocket.rotation.y = Math.PI;
  mainDoorSocket.position.set(0, 1.62, -0.13);
  doorGroup.add(mainDoorSocket);

  // Crossed faint relief lines hinting at the 4 missing Tunduk quarters
  for (const rot of [0, Math.PI / 2]) {
    const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.72, 0.025, 0.02)), ironMat);
    bar.position.set(0, 1.62, -0.14);
    bar.rotation.z = rot;
    doorGroup.add(bar);
  }
  group.add(doorGroup);

  // ---- DIM CORRIDOR OIL SCONCES (wayfinding toward Hall 15 without flattening darkness) ----
  const sconces: TashRabatSconce[] = [];
  const sconcePlacements = [
    { col: 16, row: 28, dx: -0.58 },
    { col: 18, row: 20, dx: 0.58 },
  ];
  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffae4a') })
  );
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

    const baseIntensity = 4.2;
    const light = new THREE.PointLight('#ff963f', baseIntensity, 10.0, 1.5);
    light.position.set(pos.x + sp.dx * 0.56, 2.12, pos.z);
    group.add(light);

    sconces.push({ light, flame, baseIntensity, phase: idx * 1.9 });
  });

  // ---- ATMOSPHERIC DUST MOTES ----
  const dustCount = 180;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    // Concentrate dust along central axis & grand hall 15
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

  // Subtle update for fire flicker, rising sparks & drifting dust
  const update = (elapsed: number) => {
    const flicker =
      Math.sin(elapsed * 6.2) * 0.6 + Math.sin(elapsed * 11.7) * 0.32 + Math.cos(elapsed * 3.1) * 0.25;
    hearthLight.intensity = 10.5 + flicker * 1.45;

    for (const s of sconces) {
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
    ownedGeos.forEach((g) => g.dispose());
    ownedMats.forEach((m) => m.dispose());
    ownedTex.forEach((t) => t.dispose());
  };

  return {
    group,
    hearthLight,
    hearthEmbers,
    dustPoints,
    sconces,
    mainDoorSocket,
    update,
    dispose,
  };
}
