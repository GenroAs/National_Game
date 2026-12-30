import * as THREE from 'three';
import {
  CAVE_BEAM_HEIGHT,
  CAVE_MIRROR_RADIUS,
  CaveHallDef,
} from './sulaimanCaveMap';
import { BeamSegmentResult, MirrorConfig } from './sunBeamOptics';

export interface SunBeamWorld {
  group: THREE.Group;
  syncMirrors: (mirrors: ReadonlyArray<MirrorConfig>, activeMirrorId: string | null) => void;
  syncBeams: (segments: ReadonlyArray<BeamSegmentResult>, elapsed: number, sealHit: boolean) => void;
  syncSealState: (charge: number, openProgress: number, elapsed: number) => void;
  updateAtmosphere: (elapsed: number) => void;
  dispose: () => void;
}

function createCaveRockTextures(maxAniso: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#333b44';
  ctx.fillRect(0, 0, size, size);

  // Stratified sedimentary limestone bands (Sulaiman-Too warm-cool slate rock)
  for (let y = 0; y < size; y += 3) {
    const wave = Math.sin(y * 0.09) * 14 + Math.cos(y * 0.23) * 6;
    const tone = Math.max(26, Math.min(82, 48 + wave + ((y * 17) % 13) - 6));
    const r = Math.round(tone * 1.02);
    const g = Math.round(tone * 0.99);
    const b = Math.round(tone * 1.04);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, size, 4);
  }

  // Subtle mineral speckles & damp fissures
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    const w = 2 + (i % 5);
    const h = 1 + (i % 4);
    const light = i % 3 === 0 ? 'rgba(130,138,148,0.16)' : 'rgba(12,16,22,0.28)';
    ctx.fillStyle = light;
    ctx.fillRect(x, y, w, h);
  }

  const albedo = new THREE.CanvasTexture(c);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAniso;

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    const v = Math.round(128 + Math.sin(y * 0.14) * 38 + Math.cos(y * 0.37) * 18);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(0, y, size, 3);
  }
  for (let i = 0; i < 500; i++) {
    const x = (i * 97) % size;
    const y = (i * 59) % size;
    const v = i % 2 === 0 ? 45 : 210;
    bctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    bctx.fillRect(x, y, 4 + (i % 6), 2 + (i % 3));
  }

  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = maxAniso;

  return { albedo, bump };
}

function createSolarSealTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  ctx.strokeStyle = '#ffd078';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.stroke();

  // 16 carved Kyrgyz sun rays radiating around the central spiral seal
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
    ctx.lineTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
    ctx.stroke();
  }

  // Stylized inner tunduk cross-ring motif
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
  grad.addColorStop(0, 'rgba(255,244,210,1)');
  grad.addColorStop(0.35, 'rgba(255,198,108,0.68)');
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
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

interface MirrorRig {
  id: string;
  turntable: THREE.Group;
  frameRing: THREE.Mesh;
  faceMat: THREE.MeshStandardMaterial;
  rimHighlightMat: THREE.MeshStandardMaterial;
}

interface BeamVisualSlot {
  coreMesh: THREE.Mesh;
  glowMesh: THREE.Mesh;
  flareLight: THREE.PointLight;
  spotDisc: THREE.Mesh;
  spotMat: THREE.MeshBasicMaterial;
}

export function buildSunBeamWorld(
  hall: CaveHallDef,
  initialMirrors: ReadonlyArray<MirrorConfig>,
  maxAnisotropy: number
): SunBeamWorld {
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

  const rockPack = createCaveRockTextures(maxAnisotropy);
  const wallTex = tt(rockPack.albedo);
  const bumpTex = tt(rockPack.bump);
  wallTex.repeat.set(3.5, 2.0);
  bumpTex.repeat.set(3.5, 2.0);

  const floorTex = tt(rockPack.albedo.clone());
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.wrapS = THREE.RepeatWrapping;
  floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(5, 5);
  floorTex.needsUpdate = true;

  const glowSprite = tt(createGlowSpriteTexture());
  const shadowTex = tt(createContactShadowTexture());
  const sealTex = tt(createSolarSealTexture(maxAnisotropy));

  const wallMat = tm(
    new THREE.MeshStandardMaterial({
      color: hall.wallTint,
      map: wallTex,
      bumpMap: bumpTex,
      bumpScale: 0.14,
      roughness: 0.94,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );

  const floorMat = tm(
    new THREE.MeshStandardMaterial({
      color: hall.floorTint,
      map: floorTex,
      bumpMap: bumpTex,
      bumpScale: 0.08,
      roughness: 0.92,
      metalness: 0.05,
    })
  );

  const wetStoneMat = tm(
    new THREE.MeshStandardMaterial({
      color: hall.wetStoneTint,
      bumpMap: bumpTex,
      bumpScale: 0.1,
      roughness: 0.62,
      metalness: 0.1,
    })
  );

  const bronzeDarkMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#6a4b29',
      roughness: 0.44,
      metalness: 0.86,
    })
  );

  const bronzeBrightMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#c9934c',
      roughness: 0.24,
      metalness: 0.92,
    })
  );

  const plinthStoneMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#56514b',
      bumpMap: bumpTex,
      bumpScale: 0.06,
      roughness: 0.9,
      metalness: 0.05,
    })
  );

  const contactShadowMat = tm(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    })
  );

  // ---- 1) Cavern Floor & Vaulted Dome ----
  const floorGeo = tg(new THREE.CircleGeometry(hall.floorRadius, 28));
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Irregular faceted limestone cavern walls matching hall polygon exactly
  const wallHeight = hall.wallHeight;
  for (let i = 0; i < hall.polygon.length; i++) {
    const a = hall.polygon[i];
    const b = hall.polygon[(i + 1) % hall.polygon.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    // Split gate segment symmetrically for the monumental carved Solar Seal Gate
    if (i === hall.gateWallIndex) {
      const gateCenterX = (a.x + b.x) / 2;
      const gateCenterZ = (a.z + b.z) / 2;
      const leftWallW = Math.max(0.5, (len - 2.4) / 2);
      for (const side of [-1, 1]) {
        const seg = new THREE.Mesh(tg(new THREE.BoxGeometry(leftWallW, wallHeight, 0.85)), wallMat);
        const offset = side * (1.2 + leftWallW / 2);
        seg.position.set(
          gateCenterX + (dx / len) * offset,
          wallHeight / 2 - 0.1,
          gateCenterZ + (dz / len) * offset
        );
        seg.rotation.y = -Math.atan2(dz, dx);
        group.add(seg);
      }
      const lintelH = Math.max(1.8, wallHeight - 3.0);
      const lintel = new THREE.Mesh(tg(new THREE.BoxGeometry(3.2, lintelH, 0.92)), wallMat);
      lintel.position.set(gateCenterX, 3.0 + lintelH / 2, gateCenterZ);
      lintel.rotation.y = -Math.atan2(dz, dx);
      group.add(lintel);
      continue;
    }

    const wall = new THREE.Mesh(tg(new THREE.BoxGeometry(0.95, wallHeight, len + 0.85)), wallMat);
    wall.position.set((a.x + b.x) / 2, wallHeight / 2 - 0.1, (a.z + b.z) / 2);
    wall.rotation.y = angle;
    wall.receiveShadow = true;
    group.add(wall);

    // Rock buttress ledge curving inward into the vault for natural cave silhouette
    const buttress = new THREE.Mesh(tg(new THREE.DodecahedronGeometry(1.35 + (i % 3) * 0.28, 1)), wetStoneMat);
    buttress.scale.set(0.9, 1.9, 1.1);
    buttress.position.set(a.x * 0.95, wallHeight * 0.72 + (i % 2) * 0.6, a.z * 0.95);
    buttress.rotation.set(i * 0.4, angle, 0.2);
    group.add(buttress);
  }

  // Vaulted limestone ceiling dome (crushed hemisphere framing the jagged sky-crack)
  const domeGeo = tg(new THREE.SphereGeometry(hall.domeRadius, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.54));
  const dome = new THREE.Mesh(domeGeo, tm(wallMat.clone()));
  (dome.material as THREE.MeshStandardMaterial).side = THREE.BackSide;
  dome.scale.set(1.0, 0.48, 1.0);
  dome.position.set(0, wallHeight * 0.52, 0.2);
  group.add(dome);

  // ---- 2) Jagged Sky-Crack Fissure in the South-West Cave Vault ----
  const skyGlowGroup = new THREE.Group();
  skyGlowGroup.position.set(hall.sunSource.x, hall.sunSource.y, hall.sunSource.z);
  if (initialMirrors[0]) {
    skyGlowGroup.lookAt(initialMirrors[0].x, CAVE_BEAM_HEIGHT, initialMirrors[0].z);
  }

  const crackMat = tm(
    new THREE.MeshBasicMaterial({
      color: '#fff2cf',
      side: THREE.DoubleSide,
    })
  );
  const crackMesh = new THREE.Mesh(tg(new THREE.PlaneGeometry(1.85, 0.62)), crackMat);
  crackMesh.rotation.z = 0.24;
  skyGlowGroup.add(crackMesh);

  const crackHalo = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(3.8, 2.2)),
    tm(
      new THREE.MeshBasicMaterial({
        map: glowSprite,
        color: '#ffd27a',
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    )
  );
  crackHalo.position.z = 0.08;
  skyGlowGroup.add(crackHalo);
  group.add(skyGlowGroup);

  // Warm sunlight bounce pouring from the high fissure into the west cave vault
  const sunFissureLight = new THREE.PointLight('#ffca74', 30, 22, 1.32);
  sunFissureLight.position.set(hall.sunSource.x + 0.7, hall.sunSource.y - 0.5, hall.sunSource.z - 0.5);
  group.add(sunFissureLight);

  // ---- 2b) Central Carved Stone Dais in Hall 3 (for Döö petrification in Part 3!) ----
  if (hall.hasCentralDais) {
    const daisGroup = new THREE.Group();
    const outerStep = new THREE.Mesh(
      tg(new THREE.CylinderGeometry(2.55, 2.75, 0.08, 24)),
      plinthStoneMat
    );
    outerStep.position.y = 0.04;
    outerStep.receiveShadow = true;
    daisGroup.add(outerStep);

    const innerPad = new THREE.Mesh(
      tg(new THREE.CylinderGeometry(1.75, 1.9, 0.06, 20)),
      wetStoneMat
    );
    innerPad.position.y = 0.1;
    innerPad.receiveShadow = true;
    daisGroup.add(innerPad);

    const solarRing = new THREE.Mesh(
      tg(new THREE.RingGeometry(1.38, 1.56, 32)),
      tm(
        new THREE.MeshStandardMaterial({
          color: '#c9934c',
          emissive: new THREE.Color('#7a4e1a'),
          emissiveIntensity: 0.25,
          roughness: 0.36,
          metalness: 0.85,
        })
      )
    );
    solarRing.rotation.x = -Math.PI / 2;
    solarRing.position.y = 0.135;
    daisGroup.add(solarRing);

    const innerSeal = new THREE.Mesh(
      tg(new THREE.CircleGeometry(1.22, 24)),
      tm(
        new THREE.MeshStandardMaterial({
          color: '#a87d3f',
          map: sealTex,
          emissive: new THREE.Color('#965c1b'),
          emissiveIntensity: 0.22,
          roughness: 0.45,
          metalness: 0.72,
          transparent: true,
        })
      )
    );
    innerSeal.rotation.x = -Math.PI / 2;
    innerSeal.position.y = 0.138;
    daisGroup.add(innerSeal);

    const daisAccent = new THREE.PointLight('#ffb75c', 2.4, 8.5, 1.6);
    daisAccent.position.set(0, 1.2, 0);
    daisGroup.add(daisAccent);

    group.add(daisGroup);
  }

  // ---- 3) Limestone Rock Pillars, Stalactites & Scree Boulders ----
  for (let i = 0; i < hall.pillars.length; i++) {
    const p = hall.pillars[i];
    const pillarGrp = new THREE.Group();
    pillarGrp.position.set(p.x, 0, p.z);

    // Tapered base mound -> rugged fluted trunk -> spreading stalactite crown
    const base = new THREE.Mesh(
      tg(new THREE.CylinderGeometry(p.radius * 0.96, p.radius * 1.24, 0.95, 9)),
      wetStoneMat
    );
    base.position.y = 0.45;
    pillarGrp.add(base);

    const shaft = new THREE.Mesh(
      tg(new THREE.CylinderGeometry(p.radius * 0.78, p.radius * 0.94, wallHeight - 1.8, 9)),
      wallMat
    );
    shaft.position.y = (wallHeight - 1.8) / 2 + 0.55;
    pillarGrp.add(shaft);

    const crown = new THREE.Mesh(
      tg(new THREE.CylinderGeometry(p.radius * 1.28, p.radius * 0.78, 1.65, 9)),
      wetStoneMat
    );
    crown.position.y = wallHeight - 1.1;
    pillarGrp.add(crown);

    const shadow = new THREE.Mesh(tg(new THREE.PlaneGeometry(p.radius * 2.8, p.radius * 2.8)), contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    pillarGrp.add(shadow);

    group.add(pillarGrp);
  }

  // Hanging stalactites scattered across the vaulted dome
  const stalCount = hall.hasCentralDais ? 28 : 22;
  for (let i = 0; i < stalCount; i++) {
    const ang = (i / stalCount) * Math.PI * 2 + (i % 3) * 0.14;
    const rad = 2.8 + ((i * 3.1) % (hall.domeRadius * 0.62));
    const sx = Math.cos(ang) * rad;
    const sz = Math.sin(ang) * rad;
    if (Math.hypot(sx - hall.sunSource.x, sz - hall.sunSource.z) < 2.2) continue;
    const h = 0.95 + ((i * 0.47) % 1.55);
    const cone = new THREE.Mesh(
      tg(new THREE.ConeGeometry(0.14 + (i % 3) * 0.06, h, 7)),
      wetStoneMat
    );
    cone.rotation.x = Math.PI;
    cone.position.set(sx, wallHeight + 0.25 - h * 0.5 - rad * 0.12, sz);
    group.add(cone);
  }

  // Damp mineral water pools shimmering in the cool cave light
  const poolMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#1b3142',
      emissive: '#102130',
      emissiveIntensity: 0.45,
      roughness: 0.09,
      metalness: 0.85,
    })
  );
  for (const pool of hall.pools) {
    const mesh = new THREE.Mesh(tg(new THREE.CircleGeometry(1, 20)), poolMat);
    mesh.scale.set(pool.rx, pool.rz, 1);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pool.x, 0.02, pool.z);
    group.add(mesh);
  }

  // Narrow rocky side crawl-alcoves (foreshadowing Part 3 Döö hiding crevices)
  const alcoveDarkMat = tm(new THREE.MeshBasicMaterial({ color: '#05080d' }));
  for (const alcove of hall.alcoves) {
    const ag = new THREE.Group();
    ag.position.set(alcove.x, 0, alcove.z);
    ag.rotation.y = alcove.rotY;
    const alcoveDark = new THREE.Mesh(tg(new THREE.BoxGeometry(0.6, 1.35, 1.15)), alcoveDarkMat);
    alcoveDark.position.set(0.5, 0.68, 0);
    ag.add(alcoveDark);
    const alcoveLintel = new THREE.Mesh(tg(new THREE.BoxGeometry(0.95, 0.6, 1.85)), wetStoneMat);
    alcoveLintel.position.set(0.35, 1.55, 0);
    ag.add(alcoveLintel);
    group.add(ag);
  }

  // Scattered scree boulders grounded near cave perimeter
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const dist = hall.domeRadius * 0.68 + (i % 3) * 0.55;
    const rock = new THREE.Mesh(tg(new THREE.DodecahedronGeometry(0.28 + (i % 4) * 0.11, 0)), wetStoneMat);
    rock.scale.set(1.2, 0.65, 1.0);
    rock.position.set(Math.cos(ang) * dist, 0.16, Math.sin(ang) * dist);
    rock.rotation.set(i * 0.3, i * 0.9, 0);
    group.add(rock);
  }

  // ---- 4) Monumental Carved Solar Seal Gate ----
  const sealGroup = new THREE.Group();
  sealGroup.position.set(hall.seal.x, 0, hall.seal.z);
  sealGroup.rotation.y = Math.atan2(hall.seal.normalX, hall.seal.normalZ);

  // Glowing golden chamber behind the stone doors (revealed when gate opens!)
  const exitGlowMat = tm(
    new THREE.MeshBasicMaterial({
      color: '#ffdb94',
      transparent: true,
      opacity: 0.92,
    })
  );
  const exitPortal = new THREE.Mesh(tg(new THREE.PlaneGeometry(2.35, 3.05)), exitGlowMat);
  exitPortal.position.set(0, 1.52, -0.46);
  sealGroup.add(exitPortal);

  // Left and right sliding granite doors
  const doorSlabMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#46413b',
      bumpMap: bumpTex,
      bumpScale: 0.09,
      roughness: 0.88,
      metalness: 0.14,
    })
  );
  const doorLeft = new THREE.Mesh(tg(new THREE.BoxGeometry(1.18, 3.05, 0.42)), doorSlabMat);
  doorLeft.position.set(-0.6, 1.52, 0);
  sealGroup.add(doorLeft);

  const doorRight = new THREE.Mesh(tg(new THREE.BoxGeometry(1.18, 3.05, 0.42)), doorSlabMat);
  doorRight.position.set(0.6, 1.52, 0);
  sealGroup.add(doorRight);

  // Carved stone surround frame
  for (const sx of [-1.36, 1.36]) {
    const jamb = new THREE.Mesh(tg(new THREE.BoxGeometry(0.4, 3.4, 0.65)), plinthStoneMat);
    jamb.position.set(sx, 1.7, 0.08);
    sealGroup.add(jamb);
  }
  const topArch = new THREE.Mesh(tg(new THREE.BoxGeometry(3.2, 0.45, 0.72)), plinthStoneMat);
  topArch.position.set(0, 3.25, 0.1);
  sealGroup.add(topArch);

  // Central Kyrgyz solar receptor disc glowing when the sunbeam hits it
  const sealEmissiveMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#c89b52',
      map: sealTex,
      emissive: new THREE.Color('#ffaa38'),
      emissiveIntensity: 0.18,
      roughness: 0.32,
      metalness: 0.82,
      transparent: true,
    })
  );
  const sealDisk = new THREE.Mesh(tg(new THREE.CircleGeometry(0.86, 24)), sealEmissiveMat);
  sealDisk.position.set(0, CAVE_BEAM_HEIGHT, 0.23);
  sealGroup.add(sealDisk);

  const sealRim = new THREE.Mesh(tg(new THREE.TorusGeometry(0.88, 0.06, 10, 28)), bronzeDarkMat);
  sealRim.position.set(0, CAVE_BEAM_HEIGHT, 0.24);
  sealGroup.add(sealRim);

  const sealLight = new THREE.PointLight('#ffb954', 0.6, 9.5, 1.4);
  sealLight.position.set(0, CAVE_BEAM_HEIGHT, 0.9);
  sealGroup.add(sealLight);

  group.add(sealGroup);

  // ---- 5) Composite 8-Part Ancient Bronze Mirrors ----
  const mirrorRigs: MirrorRig[] = [];
  for (const m of initialMirrors) {
    const root = new THREE.Group();
    root.position.set(m.x, 0, m.z);

    // 1. Soft grounding shadow decal
    const sh = new THREE.Mesh(tg(new THREE.PlaneGeometry(1.75, 1.75)), contactShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.015;
    root.add(sh);

    // 2. Stepped carved octagonal stone plinth grounded flush at y = 0
    const plinthLow = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.58, 0.66, 0.28, 8)), plinthStoneMat);
    plinthLow.position.y = 0.14;
    root.add(plinthLow);

    const plinthMid = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.42, 0.5, 0.58, 8)), plinthStoneMat);
    plinthMid.position.y = 0.57;
    root.add(plinthMid);

    // 3. Rotating turntable assembly driven by mirror yaw
    const turntable = new THREE.Group();
    turntable.position.y = 0.86;
    turntable.rotation.y = m.yaw;

    // 4. Toothed bronze collar gear ring
    const collar = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.36, 0.38, 0.12, 16)), bronzeDarkMat);
    collar.position.y = 0.06;
    turntable.add(collar);

    // 5. Twin curved yoke brackets holding the heavy mirror frame
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(tg(new THREE.BoxGeometry(0.085, 0.88, 0.11)), bronzeDarkMat);
      arm.position.set(sx * (CAVE_MIRROR_RADIUS + 0.04), 0.52, 0);
      turntable.add(arm);

      const handle = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8)), bronzeBrightMat);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(sx * (CAVE_MIRROR_RADIUS + 0.05), 0.55, -0.2);
      turntable.add(handle);
    }

    // 6. Ornate circular bronze mirror frame ring
    const rimHighlightMat = tm(
      new THREE.MeshStandardMaterial({
        color: '#d49d52',
        emissive: new THREE.Color('#d98c2e'),
        emissiveIntensity: 0.08,
        roughness: 0.26,
        metalness: 0.9,
      })
    );
    const frameRing = new THREE.Mesh(
      tg(new THREE.TorusGeometry(CAVE_MIRROR_RADIUS, 0.062, 12, 32)),
      rimHighlightMat
    );
    frameRing.position.y = CAVE_BEAM_HEIGHT - 0.86;
    turntable.add(frameRing);

    // 7. Gleaming polished front bronze reflective surface (facing +Z in turntable local space)
    const faceMat = tm(
      new THREE.MeshStandardMaterial({
        color: '#ffe0a8',
        emissive: new THREE.Color('#ffb54a'),
        emissiveIntensity: 0.14,
        roughness: 0.1,
        metalness: 0.96,
      })
    );
    const frontFace = new THREE.Mesh(tg(new THREE.CircleGeometry(CAVE_MIRROR_RADIUS - 0.02, 28)), faceMat);
    frontFace.position.set(0, CAVE_BEAM_HEIGHT - 0.86, 0.032);
    turntable.add(frontFace);

    // 8. Dark patinated engraved back disk (shows which side is non-reflective!)
    const backFace = new THREE.Mesh(tg(new THREE.CircleGeometry(CAVE_MIRROR_RADIUS - 0.02, 24)), bronzeDarkMat);
    backFace.rotation.y = Math.PI;
    backFace.position.set(0, CAVE_BEAM_HEIGHT - 0.86, -0.032);
    turntable.add(backFace);

    // Top crown ornament notch indicating front alignment
    const crest = new THREE.Mesh(tg(new THREE.ConeGeometry(0.07, 0.16, 6)), bronzeBrightMat);
    crest.position.set(0, CAVE_BEAM_HEIGHT - 0.86 + CAVE_MIRROR_RADIUS + 0.09, 0.01);
    turntable.add(crest);

    root.add(turntable);
    group.add(root);

    mirrorRigs.push({
      id: m.id,
      turntable,
      frameRing,
      faceMat,
      rimHighlightMat,
    });
  }

  // ---- 6) Volumetric Sunbeam Pool (Core + Outer Amber Halo + Bounce Flare + Dust Motes) ----
  const maxSlots = 8;
  const beamSlots: BeamVisualSlot[] = [];
  const beamCoreMat = tm(
    new THREE.MeshBasicMaterial({
      color: '#fff5d8',
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const beamGlowMat = tm(
    new THREE.MeshBasicMaterial({
      color: '#ffb954',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const coreGeo = tg(new THREE.CylinderGeometry(0.055, 0.055, 1, 10, 1, true));
  const glowGeo = tg(new THREE.CylinderGeometry(0.24, 0.24, 1, 12, 1, true));
  const spotGeo = tg(new THREE.PlaneGeometry(1.1, 1.1));

  for (let i = 0; i < maxSlots; i++) {
    const coreMesh = new THREE.Mesh(coreGeo, beamCoreMat);
    coreMesh.visible = false;
    group.add(coreMesh);

    const glowMesh = new THREE.Mesh(glowGeo, beamGlowMat);
    glowMesh.visible = false;
    group.add(glowMesh);

    const flareLight = new THREE.PointLight('#ffcb75', 0, 11.5, 1.5);
    group.add(flareLight);

    const spotMat = tm(
      new THREE.MeshBasicMaterial({
        map: glowSprite,
        color: '#ffe29c',
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    const spotDisc = new THREE.Mesh(spotGeo, spotMat);
    spotDisc.visible = false;
    group.add(spotDisc);

    beamSlots.push({ coreMesh, glowMesh, flareLight, spotDisc, spotMat });
  }

  // Drifting golden dust motes floating inside the sunlit cavern
  const dustCount = 160;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeeds = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = -7 + ((i * 2.13) % 14);
    dustPos[i * 3 + 1] = 0.6 + ((i * 1.47) % 5.6);
    dustPos[i * 3 + 2] = -7.5 + ((i * 2.71) % 15);
    dustSeeds[i] = i * 0.73;
  }
  const dustGeo = tg(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = tm(
    new THREE.PointsMaterial({
      map: glowSprite,
      color: '#ffe5a8',
      size: 0.14,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  group.add(dustPoints);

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
      const isActive = m.id === activeMirrorId;
      rig.rimHighlightMat.emissiveIntensity = isActive ? 0.65 : 0.08;
    }
  };

  const syncBeams = (
    segments: ReadonlyArray<BeamSegmentResult>,
    elapsed: number,
    sealHit: boolean
  ) => {
    // Brighten mirrors that are actively catching sunlight
    const litMirrorIds = new Set<string>();
    for (const seg of segments) {
      if (seg.hitKind === 'mirror' && seg.hitId) litMirrorIds.add(seg.hitId);
    }
    for (const rig of mirrorRigs) {
      rig.faceMat.emissiveIntensity = litMirrorIds.has(rig.id)
        ? 1.15 + Math.sin(elapsed * 4.2) * 0.12
        : 0.14;
    }

    for (let i = 0; i < maxSlots; i++) {
      const slot = beamSlots[i];
      const seg = segments[i];
      if (!seg) {
        slot.coreMesh.visible = false;
        slot.glowMesh.visible = false;
        slot.spotDisc.visible = false;
        slot.flareLight.intensity = 0;
        continue;
      }

      _p1.set(seg.fromX, seg.fromY, seg.fromZ);
      _p2.set(seg.toX, seg.toY, seg.toZ);
      _mid.copy(_p1).add(_p2).multiplyScalar(0.5);
      _dir.copy(_p2).sub(_p1);
      const len = Math.max(0.05, _dir.length());
      _dir.divideScalar(len);
      _q.setFromUnitVectors(_up, _dir);

      slot.coreMesh.visible = true;
      slot.coreMesh.position.copy(_mid);
      slot.coreMesh.quaternion.copy(_q);
      slot.coreMesh.scale.set(1, len, 1);

      slot.glowMesh.visible = true;
      slot.glowMesh.position.copy(_mid);
      slot.glowMesh.quaternion.copy(_q);
      slot.glowMesh.scale.set(1.0 + Math.sin(elapsed * 3.1 + i) * 0.08, len, 1.0 + Math.sin(elapsed * 3.1 + i) * 0.08);

      slot.flareLight.position.set(
        seg.toX + seg.normalX * 0.35,
        seg.toY,
        seg.toZ + seg.normalZ * 0.35
      );
      slot.flareLight.intensity = seg.hitKind === 'seal' && sealHit ? 14.0 : 8.5;

      slot.spotDisc.visible = seg.hitKind !== 'none';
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
      const spotScale = seg.hitKind === 'seal' ? 1.75 : seg.hitKind === 'mirror' ? 1.1 : 1.35;
      slot.spotDisc.scale.setScalar(spotScale + Math.sin(elapsed * 4.5 + i) * 0.06);
      slot.spotMat.opacity = seg.hitKind === 'seal' ? 1.0 : 0.78;
    }

    // Keep dust motes softly concentrated inside the bright sunlit shafts
    const attr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
    if (segments.length > 0) {
      for (let i = 0; i < dustCount; i++) {
        const seg = segments[i % segments.length];
        const t = ((dustSeeds[i] * 0.19 + elapsed * 0.065) % 1 + 1) % 1;
        const wobX = Math.sin(elapsed * 0.8 + dustSeeds[i]) * 0.42;
        const wobY = Math.cos(elapsed * 0.65 + dustSeeds[i] * 1.3) * 0.34;
        const wobZ = Math.sin(elapsed * 0.7 + dustSeeds[i] * 0.9) * 0.42;
        attr.setXYZ(
          i,
          THREE.MathUtils.lerp(seg.fromX, seg.toX, t) + wobX,
          THREE.MathUtils.lerp(seg.fromY, seg.toY, t) + wobY,
          THREE.MathUtils.lerp(seg.fromZ, seg.toZ, t) + wobZ
        );
      }
      attr.needsUpdate = true;
    }
  };

  const syncSealState = (charge: number, openProgress: number, elapsed: number) => {
    sealEmissiveMat.emissiveIntensity =
      charge > 0.01 ? 0.4 + charge * 2.9 + Math.sin(elapsed * 8) * 0.16 : 0.18;
    sealDisk.rotation.z = charge * Math.PI * 1.4;
    sealDisk.visible = openProgress < 0.25;
    sealLight.intensity = 0.6 + charge * 10.5 + openProgress * 12.0;

    // Slide heavy twin granite doors smoothly outward apart
    const slide = openProgress * 1.18;
    doorLeft.position.x = -0.6 - slide;
    doorRight.position.x = 0.6 + slide;
  };

  const updateAtmosphere = (elapsed: number) => {
    sunFissureLight.intensity = 26.0 + Math.sin(elapsed * 1.8) * 1.8;
    crackHalo.material.opacity = 0.5 + Math.sin(elapsed * 1.6) * 0.06;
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
    syncSealState,
    updateAtmosphere,
    dispose,
  };
}
