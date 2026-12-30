import * as THREE from 'three';
import {
  JAILOO_BALBALS,
  JAILOO_BOULDERS,
  JAILOO_GOAL_Z,
  JAILOO_TREES,
  JAILOO_YURTS,
  jailooTerrainHeight,
  smokeTrailPoint,
} from './jailooMap';

export interface JailooWorld {
  group: THREE.Group;
  updateAtmosphere: (elapsed: number, ember: number) => void;
  dispose: () => void;
}

/** Generate 512x512 procedural dark alpine meadow soil + grass texture & bump map */
function createMeadowTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cctx = colCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  cctx.fillStyle = '#1e261d';
  cctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#6c6c6c';
  bctx.fillRect(0, 0, size, size);

  // Subtle earthy damp pasture patches
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 10 + Math.random() * 44;
    const dirt = Math.random() < 0.35;
    cctx.fillStyle = dirt
      ? `rgba(42, 34, 24, ${0.14 + Math.random() * 0.16})`
      : `rgba(38, 52, 32, ${0.12 + Math.random() * 0.16})`;
    cctx.beginPath();
    cctx.arc(x, y, r, 0, Math.PI * 2);
    cctx.fill();

    bctx.fillStyle = `rgba(${dirt ? 70 : 145}, ${dirt ? 70 : 145}, ${dirt ? 70 : 145}, 0.2)`;
    bctx.beginPath();
    bctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bctx.fill();
  }

  // Fine high-contrast alpine grass strokes catching warm ember glow
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 4 + Math.random() * 11;
    const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.1;
    const tone = Math.random();
    cctx.strokeStyle =
      tone > 0.72
        ? 'rgba(72, 84, 52, 0.5)'
        : tone > 0.35
          ? 'rgba(42, 54, 34, 0.55)'
          : 'rgba(20, 26, 18, 0.6)';
    cctx.lineWidth = 1.2;
    cctx.beginPath();
    cctx.moveTo(x, y);
    cctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    cctx.stroke();

    bctx.strokeStyle = tone > 0.5 ? 'rgba(215,215,215,0.4)' : 'rgba(45,45,45,0.4)';
    bctx.lineWidth = 1.1;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(22, 34);
  map.anisotropy = Math.min(8, maxAniso);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(22, 34);
  bumpMap.anisotropy = Math.min(4, maxAniso);

  return { map, bumpMap };
}

/** Soft radial mist sprite for the guiding smoke trail and drifting pasture fog */
function createMistSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(225, 232, 240, 0.65)');
  g.addColorStop(0.45, 'rgba(170, 186, 206, 0.25)');
  g.addColorStop(1, 'rgba(120, 140, 165, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Build a traditional Kyrgyz felt yurt silhouette with domed roof, lattice rim, doorway & tunduk crown */
function buildKyrgyzYurt(
  scale: number,
  feltMat: THREE.Material,
  trimMat: THREE.Material,
  doorMat: THREE.Material,
  tg: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.Group {
  const g = new THREE.Group();
  const r = 3.0 * scale;
  const wallH = 1.65 * scale;

  // Cylindrical felt wall (kerege)
  const wall = new THREE.Mesh(tg(new THREE.CylinderGeometry(r, r * 1.02, wallH, 18)), feltMat);
  wall.position.y = wallH * 0.5;
  g.add(wall);

  // Woven ornamental horizontal strap around rim
  const band = new THREE.Mesh(tg(new THREE.TorusGeometry(r * 1.005, 0.06 * scale, 6, 22)), trimMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = wallH * 0.92;
  g.add(band);

  // Conical domed felt roof (uuk poles silhouette)
  const roof = new THREE.Mesh(tg(new THREE.ConeGeometry(r * 1.04, 1.55 * scale, 18)), feltMat);
  roof.position.y = wallH + 0.72 * scale;
  g.add(roof);

  // Tunduk crown ring at apex
  const tunduk = new THREE.Mesh(tg(new THREE.TorusGeometry(0.46 * scale, 0.075 * scale, 7, 16)), trimMat);
  tunduk.rotation.x = Math.PI / 2;
  tunduk.position.y = wallH + 1.48 * scale;
  g.add(tunduk);

  // Dark carved wooden doorway facing +Z (toward the trail)
  const frame = new THREE.Mesh(tg(new THREE.BoxGeometry(1.18 * scale, 1.52 * scale, 0.36 * scale)), trimMat);
  frame.position.set(0, 0.76 * scale, r * 0.96);
  g.add(frame);
  const door = new THREE.Mesh(tg(new THREE.BoxGeometry(0.88 * scale, 1.36 * scale, 0.42 * scale)), doorMat);
  door.position.set(0, 0.68 * scale, r * 0.98);
  g.add(door);

  return g;
}

export function buildJailooWorld(maxAniso: number): JailooWorld {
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

  const meadowTex = createMeadowTextures(maxAniso);
  tt(meadowTex.map);
  tt(meadowTex.bumpMap);
  const mistTex = tt(createMistSprite());

  // ---- 1) Rolling Alpine Meadow Terrain ----
  const terrainGeo = tg(new THREE.PlaneGeometry(120, 190, 96, 140));
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) - 62; // span z: +33 .. -157
    pos.setZ(i, z);
    pos.setY(i, jailooTerrainHeight(x, z));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#5a6b54',
      map: meadowTex.map,
      bumpMap: meadowTex.bumpMap,
      bumpScale: 0.25,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  group.add(terrain);

  // ---- 2) Distant Tian Shan Mountain Silhouette Ring & Pale Moonlit Sky ----
  const ridgeMat = tm(
    new THREE.MeshBasicMaterial({
      color: '#0e1624',
      side: THREE.DoubleSide,
      fog: false,
    })
  );
  const peakCount = 28;
  for (let i = 0; i < peakCount; i++) {
    const ang = (i / peakCount) * Math.PI * 2;
    const dist = 128 + (i % 3) * 16;
    const h = 30 + ((i * 37) % 34);
    const r = 26 + ((i * 19) % 18);
    const peak = new THREE.Mesh(tg(new THREE.ConeGeometry(r, h, 5)), ridgeMat);
    peak.position.set(Math.sin(ang) * dist, h * 0.42 - 4, -60 + Math.cos(ang) * dist);
    peak.rotation.y = ang * 1.3;
    peak.scale.set(1.45, 1, 0.85);
    group.add(peak);
  }

  // Pale misted moon disc hanging softly above the far mountain pass ahead
  const moonMat = tm(
    new THREE.MeshBasicMaterial({
      color: '#b8cbe3',
      fog: false,
      transparent: true,
      opacity: 0.58,
    })
  );
  const moon = new THREE.Mesh(tg(new THREE.CircleGeometry(7.2, 24)), moonMat);
  moon.position.set(-22, 46, -210);
  group.add(moon);
  const moonHalo = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(46, 46)),
    tm(
      new THREE.MeshBasicMaterial({
        map: mistTex,
        color: '#6e8db5',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        fog: false,
      })
    )
  );
  moonHalo.position.set(-22, 46, -212);
  group.add(moonHalo);

  // Subtle scattered high-altitude stars above the fog bank
  const starCount = 160;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const ang = (i * 2.399) % (Math.PI * 2);
    const elev = 0.22 + ((i * 17) % 100) / 160;
    const rad = 180;
    starPos[i * 3] = Math.cos(ang) * Math.cos(elev) * rad;
    starPos[i * 3 + 1] = Math.sin(elev) * rad + 8;
    starPos[i * 3 + 2] = -60 + Math.sin(ang) * Math.cos(elev) * rad;
  }
  const starGeo = tg(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    tm(
      new THREE.PointsMaterial({
        color: '#c9daf0',
        size: 1.0,
        transparent: true,
        opacity: 0.45,
        fog: false,
      })
    )
  );
  group.add(stars);

  // ---- 3) Traditional Kyrgyz Yurts & Starting Camp Hearth ----
  const feltMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#4a453c',
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const trimMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#2e2218',
      roughness: 0.88,
      metalness: 0.06,
    })
  );
  const doorMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#18120e',
      roughness: 0.96,
    })
  );
  const goalFeltMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#5a5449',
      emissive: '#101824',
      emissiveIntensity: 0.22,
      roughness: 0.92,
    })
  );

  // Permanent faint glow behind player at starting camp fire pit (always visible -> zero shader recompile!)
  const campEmberLight = new THREE.PointLight('#ff6a22', 2.6, 8.5, 1.8);
  group.add(campEmberLight);

  for (const lm of JAILOO_YURTS) {
    const gy = jailooTerrainHeight(lm.x, lm.z);
    if (lm.kind === 'yurt') {
      const isGoal = lm.z === JAILOO_GOAL_Z;
      const yurt = buildKyrgyzYurt(
        lm.scale,
        isGoal ? goalFeltMat : feltMat,
        trimMat,
        doorMat,
        tg
      );
      yurt.position.set(lm.x, gy - 0.1, lm.z);
      yurt.rotation.y = lm.rotY;
      group.add(yurt);

      // Subtle cold moonlit silhouette rim above grandma's yurt so player recognizes their goal through thick fog
      if (isGoal) {
        const goalBeacon = new THREE.Mesh(
          tg(new THREE.PlaneGeometry(5.5, 5.5)),
          tm(
            new THREE.MeshBasicMaterial({
              map: mistTex,
              color: '#88a7c9',
              transparent: true,
              opacity: 0.16,
              depthWrite: false,
            })
          )
        );
        goalBeacon.position.set(lm.x, gy + 4.4, lm.z);
        group.add(goalBeacon);
      }
    } else if (lm.kind === 'hearth') {
      // Ring of fire stones + bed of glowing dying embers behind the player
      const stoneMat = tm(
        new THREE.MeshStandardMaterial({ color: '#33302c', roughness: 0.92 })
      );
      for (let s = 0; s < 8; s++) {
        const a = (s / 8) * Math.PI * 2;
        const st = new THREE.Mesh(tg(new THREE.DodecahedronGeometry(0.18, 0)), stoneMat);
        st.position.set(lm.x + Math.cos(a) * 0.56, gy + 0.08, lm.z + Math.sin(a) * 0.56);
        group.add(st);
      }
      const ashBed = new THREE.Mesh(
        tg(new THREE.CylinderGeometry(0.45, 0.5, 0.08, 10)),
        tm(
          new THREE.MeshStandardMaterial({
            color: '#2a160c',
            emissive: '#ff4f14',
            emissiveIntensity: 0.95,
            roughness: 0.95,
          })
        )
      );
      ashBed.position.set(lm.x, gy + 0.04, lm.z);
      group.add(ashBed);
      campEmberLight.position.set(lm.x, gy + 0.65, lm.z);
    }
  }

  // ---- 4) Stone Balbals, Meadow Boulders & Twisted Alpine Junipers (Archa) ----
  const stoneMat = tm(
    new THREE.MeshStandardMaterial({ color: '#3b3c3f', roughness: 0.92, metalness: 0.04 })
  );
  for (const b of JAILOO_BALBALS) {
    const gy = jailooTerrainHeight(b.x, b.z);
    const balbal = new THREE.Group();
    const torso = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.28, 0.34, 1.38, 7)), stoneMat);
    torso.scale.set(1.05, 1, 0.72);
    torso.position.y = 0.68;
    balbal.add(torso);
    const head = new THREE.Mesh(tg(new THREE.DodecahedronGeometry(0.24, 1)), stoneMat);
    head.scale.set(0.95, 1.15, 0.88);
    head.position.y = 1.56;
    balbal.add(head);
    balbal.position.set(b.x, gy - 0.05, b.z);
    balbal.rotation.y = b.rotY;
    balbal.scale.setScalar(b.scale);
    group.add(balbal);
  }

  const boulderGeo = tg(new THREE.DodecahedronGeometry(0.75, 1));
  for (const r of JAILOO_BOULDERS) {
    const gy = jailooTerrainHeight(r.x, r.z);
    const mesh = new THREE.Mesh(boulderGeo, stoneMat);
    mesh.position.set(r.x, gy + 0.22 * r.scale, r.z);
    mesh.scale.set(r.scale * 1.25, r.scale * 0.68, r.scale);
    mesh.rotation.set(r.rotY * 0.2, r.rotY, r.rotY * 0.15);
    group.add(mesh);
  }

  const trunkMat = tm(
    new THREE.MeshStandardMaterial({ color: '#261e18', roughness: 0.96 })
  );
  const needleMat = tm(
    new THREE.MeshStandardMaterial({ color: '#1b281c', roughness: 0.92 })
  );
  for (const tr of JAILOO_TREES) {
    const gy = jailooTerrainHeight(tr.x, tr.z);
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.11, 0.2, 1.7, 6)), trunkMat);
    trunk.position.y = 0.82;
    tree.add(trunk);
    for (let c = 0; c < 3; c++) {
      const cone = new THREE.Mesh(
        tg(new THREE.ConeGeometry(1.15 - c * 0.24, 1.65 - c * 0.2, 7)),
        needleMat
      );
      cone.position.y = 1.65 + c * 0.85;
      cone.rotation.y = c * 0.9;
      tree.add(cone);
    }
    tree.position.set(tr.x, gy - 0.1, tr.z);
    tree.rotation.y = tr.rotY;
    tree.scale.setScalar(tr.scale);
    group.add(tree);
  }

  // ---- 5) Instanced Waving Alpine Meadow Grass Tufts along the Corridor ----
  const grassCount = 780;
  const grassGeo = tg(new THREE.ConeGeometry(0.055, 0.44, 3));
  grassGeo.translate(0, 0.22, 0);
  const grassMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#465438',
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < grassCount; i++) {
    const t = i / grassCount;
    const z = 4 - t * 136;
    const trail = smokeTrailPoint(Math.max(0, Math.min(1, (1.5 - z) / (1.5 - JAILOO_GOAL_Z))));
    const spread = (((i * 73) % 100) / 100 - 0.5) * 28;
    const gx = trail.x + spread;
    const gy = jailooTerrainHeight(gx, z);
    const sc = 0.65 + ((i * 29) % 100) / 120;
    dummy.position.set(gx, gy - 0.03, z);
    dummy.rotation.set(
      (((i * 19) % 100) / 100 - 0.5) * 0.28,
      ((i * 41) % 100) * 0.0628,
      (((i * 31) % 100) / 100 - 0.5) * 0.28
    );
    dummy.scale.set(sc, sc * (0.9 + ((i * 13) % 10) * 0.07), sc);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(i, dummy.matrix);
  }
  grassMesh.instanceMatrix.needsUpdate = true;
  group.add(grassMesh);

  // ---- 6) Ghostly Guiding Smoke Trail (дымок) leading toward grandmother's yurt ----
  const smokeCount = 120;
  const smokePos = new Float32Array(smokeCount * 3);
  const smokeSeeds = new Float32Array(smokeCount);
  for (let i = 0; i < smokeCount; i++) {
    smokeSeeds[i] = i / smokeCount;
  }
  const smokeGeo = tg(new THREE.BufferGeometry());
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokePoints = new THREE.Points(
    smokeGeo,
    tm(
      new THREE.PointsMaterial({
        map: mistTex,
        color: '#b8c8dc',
        size: 1.55,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      })
    )
  );
  smokePoints.frustumCulled = false;
  group.add(smokePoints);

  // ---- 7) Low Drifting Ground Mist Wisps across the Pasture ----
  const mistCount = 65;
  const mistPos = new Float32Array(mistCount * 3);
  const mistBase: Array<{ x: number; y: number; z: number; phase: number }> = [];
  for (let i = 0; i < mistCount; i++) {
    const t = i / mistCount;
    const z = 4 - t * 138;
    const trail = smokeTrailPoint(Math.max(0, Math.min(1, (1.5 - z) / (1.5 - JAILOO_GOAL_Z))));
    const x = trail.x + (((i * 53) % 100) / 100 - 0.5) * 32;
    const y = jailooTerrainHeight(x, z) + 0.85 + ((i * 11) % 7) * 0.14;
    mistBase.push({ x, y, z, phase: i * 0.87 });
    mistPos[i * 3] = x;
    mistPos[i * 3 + 1] = y;
    mistPos[i * 3 + 2] = z;
  }
  const mistGeo = tg(new THREE.BufferGeometry());
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  const mistPoints = new THREE.Points(
    mistGeo,
    tm(
      new THREE.PointsMaterial({
        map: mistTex,
        color: '#5f738f',
        size: 8.5,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    )
  );
  mistPoints.frustumCulled = false;
  group.add(mistPoints);

  const updateAtmosphere = (elapsed: number, ember: number) => {
    // Gentle hearth ember flicker behind the player at starting camp
    campEmberLight.intensity = 2.1 + Math.sin(elapsed * 7.2) * 0.35 + Math.cos(elapsed * 13) * 0.2;

    // Gentle wind drift on guiding smoke ribbon leading to grandmother's yurt
    const sAttr = smokeGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < smokeCount; i++) {
      const flowT = (smokeSeeds[i] + elapsed * 0.012) % 1;
      const pt = smokeTrailPoint(flowT);
      const gy = jailooTerrainHeight(pt.x, pt.z);
      const driftX = Math.sin(elapsed * 0.6 + i * 0.4) * 0.36;
      const riseY = 0.85 + Math.sin(elapsed * 0.8 + i * 0.6) * 0.2 + (flowT * 0.3);
      sAttr.setXYZ(i, pt.x + driftX, gy + riseY, pt.z);
    }
    sAttr.needsUpdate = true;

    // Slight shimmer on drifting low pasture fog wisps
    const mAttr = mistGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < mistCount; i++) {
      const b = mistBase[i];
      mAttr.setXYZ(i, b.x + Math.sin(elapsed * 0.25 + b.phase) * 1.4, b.y, b.z);
    }
    mAttr.needsUpdate = true;

    // Grass leans subtly in mountain night breeze (and gently warms as player fans the ember)
    grassMesh.rotation.z = Math.sin(elapsed * 1.15) * 0.022;
    grassMat.emissive.setRGB(ember * 0.01, ember * 0.005, 0);
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    texs.forEach((t) => t.dispose());
  };

  return {
    group,
    updateAtmosphere,
    dispose,
  };
}
