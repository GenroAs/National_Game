import * as THREE from 'three';
import {
  TASH_CELL,
  TASH_HEARTH_POS,
  TASH_PIT_POS,
  TASH_ROOMS,
  TASH_WELL_POS,
  getRoomCenterWorld,
  gridToWorld,
} from './tashRabatMap';
import { BuranaTexturePack } from './textures';

export interface TashPropsResult {
  group: THREE.Group;
  beshik: THREE.Group;
  travelerBundles: THREE.Group[];
  dispose: () => void;
}

function seededRand(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Populates all 12 cells, halls 13-15, side alcoves, upper chambers (18-22),
 * well room 25, and corridors/galleries with authentic Silk Road / Kyrgyz
 * medieval props so the caravanserai feels richly lived-in and you must
 * genuinely enter and search cells to locate the real Tunduk fragment.
 */
export function buildTashRabatProps(
  textures: BuranaTexturePack,
  shirdakTex: THREE.Texture,
  enableShadows: boolean
): TashPropsResult {
  const group = new THREE.Group();
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];

  const tg = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const tm = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  // Shared materials with distinct roughness / metalness contrast
  const woodMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#5a3f2d',
      map: textures.woodAlbedo,
      roughness: 0.86,
      metalness: 0.04,
    })
  );
  const darkWoodMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#3a281d',
      map: textures.woodAlbedo,
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  const paintedChestMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#6d2f24',
      roughness: 0.72,
      metalness: 0.05,
    })
  );
  const ironMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#2c3037',
      roughness: 0.52,
      metalness: 0.82,
    })
  );
  const copperMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#ae6a3f',
      roughness: 0.3,
      metalness: 0.86,
    })
  );
  const brassMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#c99648',
      roughness: 0.32,
      metalness: 0.84,
    })
  );
  const clayMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#8f5d42',
      roughness: 0.91,
      metalness: 0.02,
    })
  );
  const darkClayMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#674b3d',
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const sackMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#7a6952',
      roughness: 0.98,
      metalness: 0.01,
    })
  );
  const feltMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#4e372c',
      roughness: 0.96,
      metalness: 0.01,
    })
  );
  const feltRedMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#682a23',
      roughness: 0.95,
      metalness: 0.01,
    })
  );
  const shirdakMat = tm(
    new THREE.MeshStandardMaterial({
      map: shirdakTex,
      roughness: 0.97,
      metalness: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const stoneMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#6e7682',
      map: textures.stoneAlbedo,
      roughness: 0.95,
      metalness: 0.03,
    })
  );
  const ropeMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#7d6647',
      roughness: 1.0,
      metalness: 0.0,
    })
  );
  const ashWoodMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#4e3525',
      roughness: 0.92,
    })
  );

  // Shared geometries
  const stoolTopGeo = tg(new THREE.BoxGeometry(0.54, 0.07, 0.44));
  const stoolLegGeo = tg(new THREE.BoxGeometry(0.065, 0.42, 0.065));
  const chestBodyGeo = tg(new THREE.BoxGeometry(0.84, 0.44, 0.48));
  const chestLidGeo = tg(new THREE.BoxGeometry(0.88, 0.11, 0.52));
  const chestBandGeo = tg(new THREE.BoxGeometry(0.055, 0.55, 0.54));
  const sackGeo = tg(new THREE.SphereGeometry(0.24, 10, 8));
  const sackTieGeo = tg(new THREE.ConeGeometry(0.11, 0.16, 8));
  const rubbleGeo = tg(new THREE.DodecahedronGeometry(0.15, 0));
  const rugFlatGeo = tg(new THREE.PlaneGeometry(1.45, 2.0));
  const rolledRugGeo = tg(new THREE.CylinderGeometry(0.14, 0.14, 1.15, 10));
  const cordRingGeo = tg(new THREE.TorusGeometry(0.145, 0.014, 6, 12));

  // Lathe amphora / water jug silhouette (kuvshin)
  const amphoraProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.18, 0.15),
    new THREE.Vector2(0.19, 0.28),
    new THREE.Vector2(0.12, 0.42),
    new THREE.Vector2(0.065, 0.49),
    new THREE.Vector2(0.062, 0.57),
    new THREE.Vector2(0.095, 0.62),
    new THREE.Vector2(0.072, 0.62),
    new THREE.Vector2(0.052, 0.56),
  ];
  const amphoraGeo = tg(new THREE.LatheGeometry(amphoraProfile, 14));
  const ewerGeo = tg(new THREE.LatheGeometry(amphoraProfile, 12));

  // Brass offering bowl silhouette
  const bowlProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.07, 0.0),
    new THREE.Vector2(0.15, 0.05),
    new THREE.Vector2(0.17, 0.09),
    new THREE.Vector2(0.155, 0.095),
    new THREE.Vector2(0.07, 0.025),
  ];
  const bowlGeo = tg(new THREE.LatheGeometry(bowlProfile, 14));

  const addSandukChest = (x: number, z: number, rotY: number, painted = false) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const body = new THREE.Mesh(chestBodyGeo, painted ? paintedChestMat : woodMat);
    body.position.y = 0.22;
    body.castShadow = enableShadows;
    body.receiveShadow = enableShadows;
    g.add(body);
    const lid = new THREE.Mesh(chestLidGeo, darkWoodMat);
    lid.position.y = 0.48;
    g.add(lid);
    for (const bx of [-0.31, 0.31]) {
      const band = new THREE.Mesh(chestBandGeo, ironMat);
      band.position.set(bx, 0.27, 0);
      g.add(band);
    }
    const latch = new THREE.Mesh(tg(new THREE.BoxGeometry(0.12, 0.14, 0.04)), brassMat);
    latch.position.set(0, 0.4, 0.26);
    g.add(latch);
    group.add(g);
    return g;
  };

  const addWoodenStool = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const top = new THREE.Mesh(stoolTopGeo, woodMat);
    top.position.y = 0.44;
    g.add(top);
    for (const lx of [-0.21, 0.21]) {
      for (const lz of [-0.16, 0.16]) {
        const leg = new THREE.Mesh(stoolLegGeo, darkWoodMat);
        leg.position.set(lx, 0.21, lz);
        g.add(leg);
      }
    }
    group.add(g);
    return g;
  };

  const addAmphora = (x: number, z: number, scale = 1, dark = false, tilt = 0, rotY = 0) => {
    const m = new THREE.Mesh(amphoraGeo, dark ? darkClayMat : clayMat);
    m.scale.setScalar(scale);
    m.position.set(x, 0, z);
    m.rotation.set(tilt, rotY, tilt * 0.6);
    m.receiveShadow = enableShadows;
    group.add(m);
    return m;
  };

  const addGrainSacks = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const s1 = new THREE.Mesh(sackGeo, sackMat);
    s1.scale.set(1.0, 1.18, 0.92);
    s1.position.set(-0.18, 0.24, 0);
    g.add(s1);
    const t1 = new THREE.Mesh(sackTieGeo, sackMat);
    t1.position.set(-0.18, 0.56, 0);
    g.add(t1);
    const s2 = new THREE.Mesh(sackGeo, sackMat);
    s2.scale.set(1.08, 0.85, 0.96);
    s2.position.set(0.22, 0.19, 0.08);
    g.add(s2);
    group.add(g);
  };

  const addRolledRug = (x: number, z: number, rotY: number, red = false) => {
    const g = new THREE.Group();
    g.position.set(x, 0.14, z);
    g.rotation.y = rotY;
    const cyl = new THREE.Mesh(rolledRugGeo, red ? feltRedMat : feltMat);
    cyl.rotation.z = Math.PI / 2;
    g.add(cyl);
    for (const cx of [-0.34, 0.34]) {
      const cord = new THREE.Mesh(cordRingGeo, ropeMat);
      cord.rotation.y = Math.PI / 2;
      cord.position.x = cx;
      g.add(cord);
    }
    group.add(g);
  };

  const addFlatRug = (x: number, z: number, rotY: number, sx = 1, sz = 1) => {
    const r = new THREE.Mesh(rugFlatGeo, shirdakMat);
    r.rotation.x = -Math.PI / 2;
    r.rotation.z = rotY;
    r.scale.set(sx, sz, 1);
    r.position.set(x, 0.015, z);
    group.add(r);
  };

  const addRubble = (x: number, z: number, seed: number, count = 4) => {
    for (let i = 0; i < count; i++) {
      const a = seededRand(seed + i * 3.1) * Math.PI * 2;
      const dist = 0.08 + seededRand(seed + i * 5.7) * 0.34;
      const st = new THREE.Mesh(rubbleGeo, stoneMat);
      const sc = 0.55 + seededRand(seed + i * 9.3) * 0.85;
      st.scale.set(sc * 1.15, sc * 0.6, sc);
      st.position.set(x + Math.cos(a) * dist, sc * 0.07, z + Math.sin(a) * dist);
      st.rotation.set(i * 0.7, a, i * 0.4);
      group.add(st);
    }
  };

  const addBrassDecoyGlint = (x: number, y: number, z: number, isEwer: boolean) => {
    const m = new THREE.Mesh(isEwer ? ewerGeo : bowlGeo, isEwer ? copperMat : brassMat);
    if (isEwer) m.scale.setScalar(0.55);
    m.position.set(x, y, z);
    group.add(m);
  };

  // ---- 1) POPULATE ALL 12 CELLS (cell_1..cell_12) WITH RICH DISTINCT INTERIORS ----
  // Every cell looks authentically furnished with chests, jugs, stools, rugs, sacks & brass glints
  // so you CANNOT tell from the corridor which cell holds the real Tunduk fragment!
  const cellConfigs: Record<
    string,
    { seed: number; hasChest: boolean; hasStool: boolean; hasSacks: boolean; hasRug: boolean; hasDecoy: boolean }
  > = {
    cell_1: { seed: 11, hasChest: true, hasStool: true, hasSacks: false, hasRug: true, hasDecoy: true },
    cell_2: { seed: 22, hasChest: true, hasStool: true, hasSacks: true, hasRug: true, hasDecoy: false },
    cell_3: { seed: 33, hasChest: false, hasStool: true, hasSacks: true, hasRug: false, hasDecoy: true },
    cell_4: { seed: 44, hasChest: true, hasStool: false, hasSacks: true, hasRug: true, hasDecoy: true },
    cell_5: { seed: 55, hasChest: false, hasStool: true, hasSacks: false, hasRug: true, hasDecoy: false },
    cell_6: { seed: 66, hasChest: true, hasStool: true, hasSacks: false, hasRug: true, hasDecoy: true },
    cell_7: { seed: 77, hasChest: true, hasStool: true, hasSacks: true, hasRug: false, hasDecoy: false },
    cell_8: { seed: 88, hasChest: false, hasStool: true, hasSacks: true, hasRug: true, hasDecoy: true },
    cell_9: { seed: 99, hasChest: true, hasStool: false, hasSacks: true, hasRug: true, hasDecoy: true },
    cell_10: { seed: 110, hasChest: true, hasStool: true, hasSacks: false, hasRug: true, hasDecoy: false },
    cell_11: { seed: 121, hasChest: false, hasStool: true, hasSacks: true, hasRug: true, hasDecoy: true },
    cell_12: { seed: 132, hasChest: true, hasStool: true, hasSacks: false, hasRug: false, hasDecoy: true },
  };

  for (const room of TASH_ROOMS) {
    const cfg = cellConfigs[room.id];
    if (!cfg) continue;
    const rc = getRoomCenterWorld(room.id);
    const northRow = room.minRow <= 22; // north wing cells face south doorway; south wing cells face north
    const backZ = rc.z + (northRow ? -1.25 : 1.25);
    const sideSign = cfg.seed % 2 === 0 ? -1 : 1;

    if (cfg.hasRug) {
      addFlatRug(rc.x, rc.z, (seededRand(cfg.seed) - 0.5) * 0.2, 0.92, 0.78);
    }

    // Back-corner chest
    if (cfg.hasChest) {
      const cx = rc.x + sideSign * 1.12;
      addSandukChest(cx, backZ + (northRow ? 0.08 : -0.08), northRow ? 0 : Math.PI, cfg.seed % 3 === 0);
      if (cfg.hasDecoy) {
        addBrassDecoyGlint(cx + (cfg.seed % 2 === 0 ? 0.18 : -0.15), 0.535, backZ + (northRow ? 0.08 : -0.08), cfg.seed % 4 === 0);
      }
    }

    // Decoy wooden stools placed in many cells (so Shard 1's stool isn't a dead giveaway!)
    if (cfg.hasStool) {
      const sx = rc.x - sideSign * 1.16;
      const sz = rc.z + (northRow ? -0.35 : 0.35);
      addWoodenStool(sx, sz, (seededRand(cfg.seed + 7) - 0.5) * 0.45);
      if (cfg.hasDecoy && !cfg.hasChest) {
        addBrassDecoyGlint(sx, 0.475, sz, true);
      }
    }

    // Grain sacks & rolled felt mats
    if (cfg.hasSacks) {
      addGrainSacks(rc.x - sideSign * 1.05, backZ + (northRow ? 0.22 : -0.22), seededRand(cfg.seed + 4) * Math.PI);
    } else {
      addRolledRug(rc.x - sideSign * 0.95, backZ + (northRow ? 0.18 : -0.18), 0.18, cfg.seed % 2 === 1);
    }

    // Ceramic amphora clusters in every cell (1-3 jugs)
    const jugCount = 1 + (cfg.seed % 3);
    for (let j = 0; j < jugCount; j++) {
      const jx = rc.x + sideSign * (1.28 - j * 0.24) + (j === 2 ? -sideSign * 0.15 : 0);
      const jz = rc.z + (northRow ? 0.85 : -0.85) + (j % 2 === 0 ? 0.15 : -0.18);
      // Skip right in front of doorway for cell_1/cell_9
      if (Math.abs(jx - rc.x) < 0.72 && Math.abs(jz - rc.z) > 0.65) continue;
      addAmphora(jx, jz, 0.78 + seededRand(cfg.seed + j * 13) * 0.45, j % 2 === 1, j === 2 ? 0.25 : 0, j * 1.1);
    }

    // Fallen corner stones
    addRubble(rc.x + sideSign * 1.4, rc.z + (northRow ? -1.35 : 1.35), cfg.seed + 19, 3);
  }

  // ---- 2) TRADITIONAL KYRGYZ WOODEN CRADLE (БЕШИК) IN CELL 5 (ready for Part 4 lullaby scare!) ----
  const c5 = getRoomCenterWorld('cell_5');
  const beshik = new THREE.Group();
  beshik.position.set(c5.x + 1.08, 0, c5.z - 0.58);
  beshik.rotation.y = -0.35;
  const rockerGeo = tg(new THREE.TorusGeometry(0.45, 0.025, 6, 16, Math.PI * 0.55));
  for (const rz of [-0.26, 0.26]) {
    const rocker = new THREE.Mesh(rockerGeo, woodMat);
    rocker.rotation.z = Math.PI * 1.225;
    rocker.position.set(0, 0.45, rz);
    beshik.add(rocker);
  }
  const cradleBed = new THREE.Mesh(tg(new THREE.BoxGeometry(0.36, 0.08, 0.78)), darkWoodMat);
  cradleBed.position.y = 0.24;
  beshik.add(cradleBed);
  const archGeo = tg(new THREE.TorusGeometry(0.22, 0.022, 6, 14, Math.PI));
  for (const az of [-0.36, 0.36]) {
    const bow = new THREE.Mesh(archGeo, paintedChestMat);
    bow.position.set(0, 0.36, az);
    beshik.add(bow);
  }
  const topBar = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.02, 0.02, 0.82, 8)), paintedChestMat);
  topBar.rotation.x = Math.PI / 2;
  topBar.position.set(0, 0.58, 0);
  beshik.add(topBar);
  const blanket = new THREE.Mesh(tg(new THREE.BoxGeometry(0.3, 0.09, 0.5)), feltRedMat);
  blanket.position.set(0, 0.31, -0.02);
  beshik.add(blanket);
  group.add(beshik);

  // ---- 3) HALL 15 (GRAND DOMED HALL) ATMOSPHERE ----
  // Iron tripod + cast-iron kazan cauldron beside the hearth
  const kazanGroup = new THREE.Group();
  kazanGroup.position.set(TASH_HEARTH_POS.x + 1.65, 0, TASH_HEARTH_POS.z - 1.2);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const pole = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.024, 0.032, 1.55, 6)), ironMat);
    pole.position.set(Math.cos(ang) * 0.26, 0.72, Math.sin(ang) * 0.26);
    pole.rotation.set(Math.sin(ang) * 0.28, 0, -Math.cos(ang) * 0.28);
    kazanGroup.add(pole);
  }
  const kazanBowl = new THREE.Mesh(
    tg(new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58)),
    ironMat
  );
  kazanBowl.position.set(0, 0.62, 0);
  kazanGroup.add(kazanBowl);
  group.add(kazanGroup);

  // Stacked firewood bundle in Hall 15 NE corner
  const woodPile = new THREE.Group();
  woodPile.position.set(TASH_HEARTH_POS.x + 3.4, 0, TASH_HEARTH_POS.z - 2.65);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 4 - row; i++) {
      const log = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.068, 0.074, 0.78, 7)), ashWoodMat);
      log.rotation.x = Math.PI / 2;
      log.position.set((i - (3 - row) / 2) * 0.145, 0.07 + row * 0.12, 0);
      woodPile.add(log);
    }
  }
  group.add(woodPile);

  // Jugs, rugs & chests around Hall 15 corners
  addSandukChest(TASH_HEARTH_POS.x - 3.6, TASH_HEARTH_POS.z + 2.8, Math.PI / 2, true);
  addSandukChest(TASH_HEARTH_POS.x + 3.6, TASH_HEARTH_POS.z + 2.8, -Math.PI / 2, false);
  addAmphora(TASH_HEARTH_POS.x - 3.3, TASH_HEARTH_POS.z - 2.8, 1.15, false, 0, 0.5);
  addAmphora(TASH_HEARTH_POS.x - 2.8, TASH_HEARTH_POS.z - 2.95, 0.85, true, 0, 1.2);
  addFlatRug(TASH_HEARTH_POS.x, TASH_HEARTH_POS.z + 2.55, 0, 1.3, 0.82);

  // Side alcoves (west & east off Hall 15)
  const aw = getRoomCenterWorld('alcove_west');
  addGrainSacks(aw.x - 1.7, aw.z - 0.55, 0.4);
  addAmphora(aw.x - 1.5, aw.z + 0.65, 1.1, false);
  addRolledRug(aw.x + 0.2, aw.z - 0.9, 0.15, true);
  const ae = getRoomCenterWorld('alcove_east');
  addSandukChest(ae.x + 1.55, ae.z, -Math.PI / 2, true);
  addAmphora(ae.x + 0.6, ae.z + 0.72, 0.92, true);
  addGrainSacks(ae.x - 0.5, ae.z - 0.65, 1.2);

  // ---- 4) HALL 13 & HALL 14 (including 5 sleeping travelers in Hall 14 for Part 4!) ----
  const h13 = getRoomCenterWorld('hall_13');
  const benchGeo = tg(new THREE.BoxGeometry(1.85, 0.42, 0.52));
  const b1 = new THREE.Mesh(benchGeo, stoneMat);
  b1.position.set(h13.x - 2.2, 0.21, h13.z - 1.3);
  group.add(b1);
  const b2 = new THREE.Mesh(benchGeo, stoneMat);
  b2.position.set(h13.x + 0.8, 0.21, h13.z + 1.35);
  group.add(b2);
  addAmphora(h13.x - 3.3, h13.z + 1.1, 1.25, false);
  addAmphora(h13.x - 2.85, h13.z + 1.28, 0.88, true);
  addSandukChest(h13.x + 2.4, h13.z - 1.25, 0.12, false);
  addFlatRug(h13.x - 0.4, h13.z, 0, 1.35, 0.9);
  addWoodenStool(h13.x - 0.4, h13.z - 1.15, 0.35);
  addRubble(h13.x - 3.1, h13.z - 1.2, 303, 5);

  const h14 = getRoomCenterWorld('hall_14');
  const skinMat = tm(new THREE.MeshStandardMaterial({ color: '#c4a487', roughness: 0.82, metalness: 0.02 }));
  const kalpakMat = tm(new THREE.MeshStandardMaterial({ color: '#dfd6c4', roughness: 0.96, metalness: 0.0 }));
  const bootMat = tm(new THREE.MeshStandardMaterial({ color: '#241a14', roughness: 0.88, metalness: 0.06 }));
  const pillowMat = tm(new THREE.MeshStandardMaterial({ color: '#9c8369', roughness: 0.95, metalness: 0.0 }));
  const tunicMat = tm(new THREE.MeshStandardMaterial({ color: '#3b302a', roughness: 0.94, metalness: 0.02 }));
  const hairMat = tm(new THREE.MeshStandardMaterial({ color: '#1b1512', roughness: 0.95, metalness: 0.0 }));
  const wickGlowMat = tm(new THREE.MeshBasicMaterial({ color: '#ffbd5e' }));

  const travelerBundles: THREE.Group[] = [];
  const blanketMats = [feltRedMat, feltMat];
  for (let i = 0; i < 5; i++) {
    const tx = h14.x - 5.2 + i * 2.45;
    const tz = h14.z - 0.92;

    // Persistent sleeping pallet & pillow (stays behind when a traveler mysteriously vanishes!)
    const pallet = new THREE.Group();
    pallet.position.set(tx, 0, tz);
    const mat = new THREE.Mesh(tg(new THREE.BoxGeometry(1.92, 0.06, 0.92)), shirdakMat);
    mat.position.y = 0.03;
    pallet.add(mat);

    const pillow = new THREE.Mesh(tg(new THREE.BoxGeometry(0.36, 0.14, 0.56)), pillowMat);
    pillow.position.set(-0.68, 0.11, 0);
    pillow.rotation.z = 0.08;
    pallet.add(pillow);
    group.add(pallet);

    // Toggleable sleeping human figure
    const figure = new THREE.Group();
    figure.position.set(tx, 0, tz);

    // Broad shoulders & tunic chest emerging above the folded blanket
    const shoulders = new THREE.Mesh(tg(new THREE.BoxGeometry(0.34, 0.24, 0.52)), tunicMat);
    shoulders.position.set(-0.34, 0.18, 0);
    shoulders.rotation.z = -0.06;
    figure.add(shoulders);

    // Thick patterned blanket over torso + slightly raised bent knees mound
    const quiltTorso = new THREE.Mesh(
      tg(new THREE.CylinderGeometry(0.24, 0.28, 0.72, 10)),
      blanketMats[i % blanketMats.length]
    );
    quiltTorso.rotation.z = Math.PI / 2;
    quiltTorso.scale.set(0.68, 1, 1.18);
    quiltTorso.position.set(0.12, 0.17, 0);
    figure.add(quiltTorso);

    const quiltKnees = new THREE.Mesh(
      tg(new THREE.SphereGeometry(0.25, 10, 8)),
      blanketMats[i % blanketMats.length]
    );
    quiltKnees.scale.set(1.25, 0.78, 1.08);
    quiltKnees.position.set(0.42, 0.19, 0.02);
    figure.add(quiltKnees);

    const quiltFold = new THREE.Mesh(tg(new THREE.BoxGeometry(0.14, 0.24, 0.62)), feltMat);
    quiltFold.position.set(-0.18, 0.18, 0);
    figure.add(quiltFold);

    // Clearly human head resting sideways on the pillow
    const head = new THREE.Mesh(tg(new THREE.SphereGeometry(0.145, 14, 12)), skinMat);
    head.scale.set(1.12, 0.96, 0.94);
    head.position.set(-0.66, 0.27, 0.02);
    head.rotation.set(0.22, 0.18, -0.14);
    figure.add(head);

    // Distinctive nose bridge & closed eye shadow line so face reads immediately as a sleeper
    const nose = new THREE.Mesh(tg(new THREE.BoxGeometry(0.055, 0.032, 0.032)), skinMat);
    nose.position.set(-0.63, 0.27, 0.15);
    figure.add(nose);
    for (const ex of [-0.68, -0.58]) {
      const eyeLine = new THREE.Mesh(tg(new THREE.BoxGeometry(0.036, 0.01, 0.016)), hairMat);
      eyeLine.position.set(ex, 0.30, 0.142);
      figure.add(eyeLine);
    }

    // Traditional white Kyrgyz ak-kalpak (for men) or dark wool headscarf (for variety)
    if (i % 2 === 0) {
      const kalpak = new THREE.Mesh(tg(new THREE.ConeGeometry(0.13, 0.24, 4)), kalpakMat);
      kalpak.position.set(-0.79, 0.28, -0.02);
      kalpak.rotation.z = Math.PI / 2 - 0.12;
      kalpak.rotation.x = Math.PI / 4;
      figure.add(kalpak);
      const brim = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.135, 0.14, 0.05, 8)), bootMat);
      brim.position.set(-0.72, 0.28, -0.01);
      brim.rotation.z = Math.PI / 2 - 0.12;
      figure.add(brim);
    } else {
      const scarf = new THREE.Mesh(tg(new THREE.SphereGeometry(0.158, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65)), feltMat);
      scarf.position.set(-0.69, 0.27, 0);
      scarf.rotation.z = Math.PI / 2 + 0.15;
      figure.add(scarf);
    }

    // One bent arm + pale hand resting across the blanket
    const arm = new THREE.Mesh(tg(new THREE.CapsuleGeometry(0.052, 0.34, 4, 8)), tunicMat);
    arm.position.set(-0.14, 0.31, 0.18);
    arm.rotation.set(0.42, 0, Math.PI / 2 - 0.22);
    figure.add(arm);
    const hand = new THREE.Mesh(tg(new THREE.SphereGeometry(0.052, 8, 8)), skinMat);
    hand.position.set(0.07, 0.29, 0.14);
    figure.add(hand);

    // Pair of dark leather boots peeking unmistakably out from under the blanket bottom
    for (const bz of [-0.14, 0.14]) {
      const boot = new THREE.Mesh(tg(new THREE.BoxGeometry(0.18, 0.22, 0.13)), bootMat);
      boot.position.set(0.76, 0.14, bz);
      boot.rotation.z = -0.18;
      figure.add(boot);
    }

    travelerBundles.push(figure);
    group.add(figure);
  }

  // Two warm brass oil lamps illuminating the row of 5 sleeping travelers in Hall 14
  for (const lx of [h14.x - 3.9, h14.x + 1.0]) {
    const lz = h14.z + 0.08;
    const lampBase = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.09, 0.12, 0.06, 10)), brassMat);
    lampBase.position.set(lx, 0.03, lz);
    group.add(lampBase);
    const lampFlame = new THREE.Mesh(tg(new THREE.ConeGeometry(0.03, 0.09, 6)), wickGlowMat);
    lampFlame.position.set(lx, 0.095, lz);
    group.add(lampFlame);
    const lampLight = new THREE.PointLight('#ffaa4c', 3.4, 7.2, 1.5);
    lampLight.position.set(lx, 0.55, lz);
    group.add(lampLight);
  }

  addAmphora(h14.x + 6.4, h14.z + 1.1, 1.15, false);
  addGrainSacks(h14.x - 6.6, h14.z + 1.1, 0.6);
  addRubble(h14.x + 3.2, h14.z + 1.3, 404, 4);

  // ---- 5) UPPER CHAMBERS (18, 19, 21, 22), WELL 25, PIT 20 ----
  const r18 = getRoomCenterWorld('room_18');
  addSandukChest(r18.x - 1.8, r18.z - 0.6, Math.PI / 2, false);
  addAmphora(r18.x - 0.4, r18.z + 0.75, 0.9, true);
  addGrainSacks(r18.x + 1.2, r18.z - 0.6, 0.3);

  const r19 = getRoomCenterWorld('room_19');
  addWoodenStool(r19.x + 0.2, r19.z - 1.25, 0.2);
  addRubble(r19.x - 1.2, r19.z + 1.2, 505, 4);

  const r21 = getRoomCenterWorld('room_21');
  addSandukChest(r21.x + 1.2, r21.z - 1.2, 0, true);
  addGrainSacks(r21.x - 1.1, r21.z + 1.1, 1.1);
  addAmphora(r21.x + 0.6, r21.z + 1.25, 1.05, false);

  const r22 = getRoomCenterWorld('room_22');
  addRolledRug(r22.x + 1.4, r22.z - 0.55, 0.25, false);
  addWoodenStool(r22.x - 0.6, r22.z - 0.6, -0.3);
  addBrassDecoyGlint(r22.x - 0.6, 0.475, r22.z - 0.6, false);

  // Well Room 25 props
  addAmphora(TASH_WELL_POS.x - 1.25, TASH_WELL_POS.z - 1.15, 1.02, false);
  addAmphora(TASH_WELL_POS.x - 0.85, TASH_WELL_POS.z - 1.32, 0.76, true);
  const wellCoil = new THREE.Mesh(tg(new THREE.TorusGeometry(0.24, 0.04, 8, 16)), ropeMat);
  wellCoil.rotation.x = Math.PI / 2;
  wellCoil.position.set(TASH_WELL_POS.x - 1.22, 0.04, TASH_WELL_POS.z + 1.15);
  group.add(wellCoil);
  const spareBucket = new THREE.Mesh(
    tg(new THREE.CylinderGeometry(0.18, 0.14, 0.3, 10)),
    woodMat
  );
  spareBucket.position.set(TASH_WELL_POS.x + 1.2, 0.15, TASH_WELL_POS.z + 1.2);
  group.add(spareBucket);

  // Pit Room 20 props (iron wall shackles & broken crate planks)
  addRubble(TASH_PIT_POS.x - 1.35, TASH_PIT_POS.z - 1.35, 606, 5);
  addWoodenStool(TASH_PIT_POS.x + 1.2, TASH_PIT_POS.z - 1.3, 0.55);

  // ---- 6) CORRIDOR & GALLERY ATMOSPHERE (NO hiding clutter blocking chases!) ----
  const corridorRubbleSpots: Array<[number, number, number]> = [
    [16, 30, 701],
    [18, 26, 702],
    [16, 22, 703],
    [18, 18, 704],
    [6, 24, 705],
    [14, 25, 706],
    [20, 24, 707],
    [28, 25, 708],
    [3, 10, 709],
    [5, 4, 710],
    [29, 11, 711],
    [31, 6, 712],
  ];
  for (const [col, row, seed] of corridorRubbleSpots) {
    const p = gridToWorld(col, row);
    addRubble(p.x + (seededRand(seed) - 0.5) * 0.45, p.z + (seededRand(seed + 1) - 0.5) * 0.45, seed, 3);
  }

  // Scattered amphora pairs framing the main corridor entrance fork so the first glance looks rich!
  const forkW = gridToWorld(15, 24);
  const forkE = gridToWorld(19, 24);
  addAmphora(forkW.x + 0.35, forkW.z - 0.48, 0.92, false);
  addAmphora(forkW.x + 0.12, forkW.z - 0.32, 0.68, true);
  addAmphora(forkE.x - 0.35, forkE.z - 0.48, 0.96, true);
  addRolledRug(gridToWorld(16, 32).x - 0.32, gridToWorld(16, 32).z, Math.PI / 2, true);
  addGrainSacks(gridToWorld(18, 32).x + 0.25, gridToWorld(18, 32).z - 0.1, 0.4);

  return {
    group,
    beshik,
    travelerBundles,
    dispose: () => {
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
    },
  };
}
