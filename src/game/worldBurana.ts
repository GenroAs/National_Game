import * as THREE from 'three';
import { AABB2D, CircleCollider, InteractableKind, Vec2 } from './types';
import { BuranaTexturePack } from './textures';

export interface WorldInteractable {
  id: string;
  kind: InteractableKind;
  position: THREE.Vector3;
  maxDistance: number;
  mesh: THREE.Object3D;
  collected: boolean;
}

export interface BuranaWorld {
  group: THREE.Group;
  wallBoxes: AABB2D[];
  circleColliders: CircleCollider[];
  worldRadius: number;
  patrolWaypoints: Vec2[];
  wardrobeHidePos: THREE.Vector3;
  wardrobeHideYaw: number;
  wardrobeExitPos: THREE.Vector3;
  wardrobeFrontVec: Vec2;
  wardrobeDoorLeft: THREE.Group;
  wardrobeDoorRight: THREE.Group;
  interactables: WorldInteractable[];
  lanternLights: THREE.PointLight[];
  hairStrandGroup: THREE.Group;
  hairGlowLight: THREE.PointLight;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export function buildBuranaWorld(textures: BuranaTexturePack): BuranaWorld {
  const group = new THREE.Group();
  group.name = 'burana_world';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const wallBoxes: AABB2D[] = [];
  const circleColliders: CircleCollider[] = [];
  const interactables: WorldInteractable[] = [];
  const lanternLights: THREE.PointLight[] = [];

  // Shared PBR Materials
  const brickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.brickAlbedo,
      bumpMap: textures.brickBump,
      bumpScale: 0.08,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const darkBrickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8b4a0,
      map: textures.brickAlbedo,
      bumpMap: textures.brickBump,
      bumpScale: 0.1,
      roughness: 0.92,
      metalness: 0.03,
    })
  );
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.groundAlbedo,
      bumpMap: textures.groundBump,
      bumpScale: 0.05,
      roughness: 0.96,
      metalness: 0.02,
    })
  );
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.stoneAlbedo,
      bumpMap: textures.stoneBump,
      bumpScale: 0.07,
      roughness: 0.86,
      metalness: 0.05,
    })
  );
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.woodAlbedo,
      bumpMap: textures.woodBump,
      bumpScale: 0.05,
      roughness: 0.72,
      metalness: 0.08,
    })
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a259,
      roughness: 0.28,
      metalness: 0.88,
    })
  );
  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3a3e44,
      roughness: 0.48,
      metalness: 0.8,
    })
  );

  // 1. Extended steppe terrain (no boxed void!)
  const terrainGeo = trackGeo(new THREE.CircleGeometry(120, 48));
  terrainGeo.rotateX(-Math.PI / 2);
  const terrain = new THREE.Mesh(terrainGeo, groundMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Raised stone courtyard walkway from spawn toward the tower arch
  const pathMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa89f92,
      map: textures.stoneAlbedo,
      bumpMap: textures.stoneBump,
      bumpScale: 0.08,
      roughness: 0.9,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  // Individual weathered stepping flagstones leading to the arch
  for (let i = 0; i < 11; i++) {
    const z = 5.4 + i * 1.28;
    const w = 2.7 + Math.sin(i * 2.1) * 0.35;
    const flag = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w, 0.05, 0.98)),
      pathMat
    );
    flag.position.set(Math.sin(i * 1.7) * 0.14, 0.025, z);
    flag.rotation.y = Math.sin(i * 2.4) * 0.03;
    flag.receiveShadow = true;
    group.add(flag);
  }

  // Chamber interior stone floor slightly raised to prevent z-fighting
  const chamberFloorGeo = trackGeo(new THREE.BoxGeometry(8.8, 0.05, 8.8));
  const chamberFloor = new THREE.Mesh(chamberFloorGeo, pathMat);
  chamberFloor.position.set(0, 0.025, 0);
  chamberFloor.receiveShadow = true;
  group.add(chamberFloor);

  // Kyrgyz shyrdak felt carpet inside the sanctuary leading to the altar
  const rugGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.03, 5.2));
  const rugMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9cbb8,
      map: textures.shyrdakAlbedo,
      roughness: 0.97,
      metalness: 0.0,
    })
  );
  const rug = new THREE.Mesh(rugGeo, rugMat);
  rug.position.set(0, 0.065, -0.4);
  rug.receiveShadow = true;
  group.add(rug);

  // 2. Moonlit Sky Dome + Distant Tian Shan / Ala-Too Mountain Ring
  const skyGeo = trackGeo(new THREE.SphereGeometry(118, 28, 18));
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x04070e) },
        horizonColor: { value: new THREE.Color(0x101928) },
        moonDir: { value: new THREE.Vector3(0.38, 0.34, -0.86).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 moonDir;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.5));
          float moonDot = max(dot(normalize(vWorldDir), moonDir), 0.0);
          float disc = smoothstep(0.9978, 0.9991, moonDot);
          col += vec3(0.76, 0.84, 0.96) * disc * 0.95;
          col += vec3(0.22, 0.31, 0.48) * pow(moonDot, 36.0) * 0.42;
          col += vec3(0.11, 0.16, 0.26) * pow(moonDot, 8.0) * 0.25;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // Soft circular starfield points
  const starCount = 280;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.4 + 0.12;
    const r = 104;
    starPos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
    starPos[i * 3 + 1] = Math.sin(phi) * r;
    starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
  }
  const starGeo = trackGeo(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xdbe6ff,
      map: textures.glowSprite,
      size: 1.15,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
  );
  group.add(new THREE.Points(starGeo, starMat));

  // Mountain horizon ring (natural outdoor boundary)
  const mountainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0e1522,
      roughness: 0.99,
      metalness: 0.0,
      flatShading: true,
    })
  );
  const peakGeo = trackGeo(new THREE.ConeGeometry(16, 20, 7));
  const mountainCount = 28;
  const mountains = new THREE.InstancedMesh(peakGeo, mountainMat, mountainCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < mountainCount; i++) {
    const angle = (i / mountainCount) * Math.PI * 2 + (i % 3) * 0.05;
    const radius = 64 + (i % 4) * 5;
    const sx = 1.05 + (i % 5) * 0.25;
    const sy = 0.72 + Math.sin(i * 1.9) * 0.42 + 0.35;
    dummy.position.set(Math.cos(angle) * radius, sy * 6.8 - 1.5, Math.sin(angle) * radius);
    dummy.rotation.set(0, angle * 1.7, 0);
    dummy.scale.set(sx, sy, 0.9 + (i % 3) * 0.15);
    dummy.updateMatrix();
    mountains.setMatrixAt(i, dummy.matrix);
  }
  mountains.computeBoundingSphere();
  group.add(mountains);

  // Low weathered earthen perimeter mound ring at playable radius (soft boundary)
  const moundGeo = trackGeo(new THREE.DodecahedronGeometry(2.2, 0));
  const moundMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262422,
      bumpMap: textures.stoneBump,
      bumpScale: 0.08,
      roughness: 0.97,
      flatShading: true,
    })
  );
  const rockCount = 42;
  const borderRocks = new THREE.InstancedMesh(moundGeo, moundMat, rockCount);
  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2;
    const r = 30.5 + Math.sin(i * 3.1) * 1.4;
    dummy.position.set(Math.cos(angle) * r, 0.35, Math.sin(angle) * r);
    dummy.rotation.set(i * 0.3, angle, i * 0.2);
    dummy.scale.set(1.5 + (i % 3) * 0.4, 0.48 + (i % 2) * 0.3, 1.1);
    dummy.updateMatrix();
    borderRocks.setMatrixAt(i, dummy.matrix);
  }
  borderRocks.computeBoundingSphere();
  group.add(borderRocks);

  // Crossed slender dry steppe grass blades (replaces geometric cones!)
  const bladeGeo = trackGeo(new THREE.PlaneGeometry(0.42, 0.48));
  bladeGeo.translate(0, 0.22, 0);
  const bladeCanvas = document.createElement('canvas');
  bladeCanvas.width = 64;
  bladeCanvas.height = 64;
  const bCtx = bladeCanvas.getContext('2d')!;
  bCtx.clearRect(0, 0, 64, 64);
  const blades = [
    [12, 64, 4, 24, 10],
    [22, 64, 16, 12, 20],
    [32, 64, 30, 8, 34],
    [40, 64, 46, 14, 42],
    [50, 64, 59, 26, 52],
  ];
  for (const [x0, y0, cx, cy, x1] of blades) {
    bCtx.strokeStyle = '#6f694b';
    bCtx.lineWidth = 4;
    bCtx.lineCap = 'round';
    bCtx.beginPath();
    bCtx.moveTo(x0, y0);
    bCtx.quadraticCurveTo(cx, cy + 16, x1, cy);
    bCtx.stroke();
  }
  const bladeTex = new THREE.CanvasTexture(bladeCanvas);
  bladeTex.colorSpace = THREE.SRGBColorSpace;
  const bladeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: bladeTex,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const tuftCount = 150;
  const tufts = new THREE.InstancedMesh(bladeGeo, bladeMat, tuftCount * 2);
  const tint = new THREE.Color();
  let tIdx = 0;
  for (let i = 0; i < tuftCount; i++) {
    const angle = i * 2.39996;
    const r = 6.2 + ((i * 7.3) % 19.5);
    const tx = Math.cos(angle) * r;
    const tz = Math.sin(angle) * r;
    if (Math.abs(tx) < 2.2 && tz > 3 && tz < 20) continue;
    const s = 0.72 + (i % 5) * 0.14;
    tint.setHSL(0.12 + (i % 3) * 0.02, 0.22, 0.3 + (i % 4) * 0.04);
    for (let cross = 0; cross < 2; cross++) {
      dummy.position.set(tx, 0, tz);
      dummy.rotation.set(0, angle + cross * (Math.PI / 2), 0);
      dummy.scale.set(s, s * (0.75 + (i % 3) * 0.16), s);
      dummy.updateMatrix();
      tufts.setMatrixAt(tIdx, dummy.matrix);
      tufts.setColorAt(tIdx, tint);
      tIdx++;
    }
  }
  tufts.count = tIdx;
  tufts.computeBoundingSphere();
  group.add(tufts);

  // 3. BURANA TOWER — Iconic Karakhanid minaret with enterable lower sanctuary chamber
  const towerGroup = new THREE.Group();
  towerGroup.name = 'burana_tower';
  group.add(towerGroup);

  const addWallSegment = (
    id: string,
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material
  ) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    towerGroup.add(mesh);
    wallBoxes.push({
      id,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
    });
  };

  // Lower chamber walls (8.2m x 8.2m interior, 3.6m wide south entrance!)
  const wallH = 5.4;
  addWallSegment('tower_back', 0, wallH / 2, -4.65, 10.4, wallH, 1.1, brickMat);
  addWallSegment('tower_left', -4.65, wallH / 2, 0, 1.1, wallH, 8.2, brickMat);
  addWallSegment('tower_right', 4.65, wallH / 2, 0, 1.1, wallH, 8.2, brickMat);
  addWallSegment('tower_front_l', -3.45, wallH / 2, 4.65, 3.3, wallH, 1.1, brickMat);
  addWallSegment('tower_front_r', 3.45, wallH / 2, 4.65, 3.3, wallH, 1.1, brickMat);

  // Solid brick lintel & ornamental arch framing the south entrance
  const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 1.9, 1.25)), darkBrickMat);
  lintel.position.set(0, 4.45, 4.65);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  towerGroup.add(lintel);

  const archShape = new THREE.Shape();
  archShape.moveTo(-2.1, 0);
  archShape.lineTo(-2.1, 3.9);
  archShape.lineTo(2.1, 3.9);
  archShape.lineTo(2.1, 0);
  archShape.lineTo(1.75, 0);
  archShape.lineTo(1.75, 2.3);
  archShape.absarc(0, 2.3, 1.75, 0, Math.PI, false);
  archShape.lineTo(-1.75, 0);
  archShape.closePath();

  const archGeo = trackGeo(
    new THREE.ExtrudeGeometry(archShape, {
      depth: 1.38,
      bevelEnabled: true,
      bevelSize: 0.06,
      bevelThickness: 0.06,
      bevelSegments: 2,
    })
  );
  archGeo.translate(0, 0, -0.69);
  const archFrame = new THREE.Mesh(archGeo, darkBrickMat);
  archFrame.position.set(0, 0, 4.65);
  archFrame.castShadow = true;
  archFrame.receiveShadow = true;
  towerGroup.add(archFrame);

  // Octagonal plinth cornice collar above lower chamber
  const collarGeo = trackGeo(new THREE.CylinderGeometry(4.95, 5.45, 1.4, 8));
  const collar = new THREE.Mesh(collarGeo, darkBrickMat);
  collar.position.y = 5.9;
  collar.rotation.y = Math.PI / 8;
  collar.castShadow = true;
  collar.receiveShadow = true;
  towerGroup.add(collar);

  // Interior ceiling slab so looking up inside chamber feels enclosed and ominous
  const ceilingGeo = trackGeo(new THREE.BoxGeometry(9.6, 0.4, 9.6));
  const ceiling = new THREE.Mesh(ceilingGeo, darkBrickMat);
  ceiling.position.set(0, 5.25, 0);
  towerGroup.add(ceiling);

  // Upper tapered cylindrical minaret shaft rising 21m+ into the night sky
  const shaftGeo = trackGeo(new THREE.CylinderGeometry(2.65, 4.25, 17.5, 28));
  const shaft = new THREE.Mesh(shaftGeo, brickMat);
  shaft.position.y = 15.1;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  towerGroup.add(shaft);

  // Decorative projecting Karakhanid relief rings around the tower shaft
  for (const [ry, rr, rh] of [
    [8.2, 4.02, 0.55],
    [11.8, 3.68, 0.6],
    [15.4, 3.35, 0.55],
    [19.2, 3.02, 0.62],
    [22.4, 2.75, 0.5],
  ]) {
    const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rr, rr + 0.06, rh, 28)), darkBrickMat);
    band.position.y = ry;
    band.castShadow = true;
    towerGroup.add(band);
  }

  // Weathered ruined parapet rim at the top of the minaret
  const crownGeo = trackGeo(new THREE.CylinderGeometry(2.85, 2.65, 1.35, 24));
  const crown = new THREE.Mesh(crownGeo, darkBrickMat);
  crown.position.y = 24.1;
  towerGroup.add(crown);

  // 4. INTERIOR ALTAR & GLOWING ALBASTY HAIR STRAND (Objective)
  const altarGroup = new THREE.Group();
  altarGroup.position.set(0, 0, -2.4);
  group.add(altarGroup);

  const altarBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.72, 1.05)), stoneMat);
  altarBase.position.y = 0.36;
  altarBase.castShadow = true;
  altarBase.receiveShadow = true;
  altarGroup.add(altarBase);

  const altarTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.72, 0.16, 1.22)), stoneMat);
  altarTop.position.y = 0.8;
  altarTop.castShadow = true;
  altarGroup.add(altarTop);

  // Small brass offering bowl on altar
  const bowlPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.28, 0.12),
    new THREE.Vector2(0.25, 0.14),
    new THREE.Vector2(0.16, 0.04),
    new THREE.Vector2(0.0, 0.04),
  ];
  const bowl = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(bowlPts, 18)), brassMat);
  bowl.position.y = 0.88;
  altarGroup.add(bowl);

  circleColliders.push({ id: 'altar', x: 0, z: -2.4, radius: 0.92 });

  // Shimmering braided lock of Albasty's hair hovering above the bowl
  const hairStrandGroup = new THREE.Group();
  hairStrandGroup.position.set(0, 1.32, -2.4);
  group.add(hairStrandGroup);

  const curvePts = [
    new THREE.Vector3(-0.18, 0.04, 0),
    new THREE.Vector3(-0.07, 0.12, 0.05),
    new THREE.Vector3(0.05, 0.0, -0.05),
    new THREE.Vector3(0.18, -0.1, 0.04),
    new THREE.Vector3(0.24, -0.22, -0.02),
  ];
  const hairCurve = new THREE.CatmullRomCurve3(curvePts);
  const braidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4dca8,
      emissive: 0xd49b46,
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metalness: 0.65,
    })
  );
  const hairTube = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(hairCurve, 24, 0.028, 8, false)), braidMat);
  hairStrandGroup.add(hairTube);

  const hairGlowSprite = new THREE.Sprite(
    trackMat(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );
  hairGlowSprite.scale.set(1.25, 1.25, 1);
  hairStrandGroup.add(hairGlowSprite);

  const hairGlowLight = new THREE.PointLight(0xeab563, 3.2, 8.5, 2);
  hairGlowLight.position.set(0, 1.55, -2.4);
  group.add(hairGlowLight);

  interactables.push({
    id: 'hair_strand',
    kind: 'hair_strand',
    position: new THREE.Vector3(0, 1.32, -2.4),
    maxDistance: 3.1,
    mesh: hairStrandGroup,
    collected: false,
  });

  // 5. ONE HIDING SPOT: Carved Kyrgyz Wooden Wardrobe (Шкаф) inside tower chamber west wall
  const wardrobeGroup = new THREE.Group();
  wardrobeGroup.name = 'hiding_wardrobe';
  // Positioned flush along interior west wall, facing +X into the chamber
  wardrobeGroup.position.set(-3.45, 0, 1.4);
  wardrobeGroup.rotation.y = Math.PI / 2; // local +Z faces +X world
  group.add(wardrobeGroup);

  const wBodyW = 1.46;
  const wBodyH = 2.28;
  const wBodyD = 0.96;

  // Solid back, side panels, top & bottom (hollow interior for peeking!)
  const wBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wBodyW, wBodyH, 0.08)), woodMat);
  wBack.position.set(0, wBodyH / 2, -wBodyD / 2 + 0.04);
  wBack.castShadow = true;
  wBack.receiveShadow = true;
  wardrobeGroup.add(wBack);

  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, wBodyH, wBodyD)), woodMat);
    side.position.set(sx * (wBodyW / 2 - 0.04), wBodyH / 2, 0);
    side.castShadow = true;
    side.receiveShadow = true;
    wardrobeGroup.add(side);
  }
  const wTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wBodyW + 0.16, 0.16, wBodyD + 0.14)), woodMat);
  wTop.position.set(0, wBodyH + 0.06, 0.02);
  wTop.castShadow = true;
  wardrobeGroup.add(wTop);

  // Ornamental stepped crown ridge (Kyrgyz chest silhouette)
  const wCrown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wBodyW * 0.65, 0.18, wBodyD * 0.62)), woodMat);
  wCrown.position.set(0, wBodyH + 0.22, 0);
  wardrobeGroup.add(wCrown);

  const wBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wBodyW + 0.08, 0.14, wBodyD + 0.06)), woodMat);
  wBase.position.set(0, 0.07, 0);
  wardrobeGroup.add(wBase);

  // Slatted double doors with brass handles (so hiding feels tactile and peek-through)
  const makeSlattedDoor = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (wBodyW / 2 - 0.08), wBodyH / 2, wBodyD / 2 - 0.03);
    const doorW = wBodyW / 2 - 0.09;
    const frameH = wBodyH - 0.22;

    // Lower solid panel
    const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW, 0.9, 0.05)), woodMat);
    lower.position.set(-side * doorW / 2, -frameH / 2 + 0.45, 0);
    pivot.add(lower);

    // Top solid rail
    const topRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW, 0.28, 0.05)), woodMat);
    topRail.position.set(-side * doorW / 2, frameH / 2 - 0.14, 0);
    pivot.add(topRail);

    // Vertical slats in eye-level section for tense peeking!
    const slatCount = 4;
    for (let s = 0; s < slatCount; s++) {
      const slatX = -side * (0.09 + (s / (slatCount - 1)) * (doorW - 0.18));
      const slat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.065, 0.9, 0.04)), woodMat);
      slat.position.set(slatX, 0.34, 0);
      pivot.add(slat);
    }

    // Brass ring handle
    const handle = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.048, 0.012, 8, 16)), brassMat);
    handle.position.set(-side * (doorW - 0.11), 0.05, 0.05);
    pivot.add(handle);

    wardrobeGroup.add(pivot);
    return pivot;
  };

  const wardrobeDoorLeft = makeSlattedDoor(-1);
  const wardrobeDoorRight = makeSlattedDoor(1);

  wallBoxes.push({
    id: 'wardrobe_box',
    minX: -3.96,
    maxX: -2.95,
    minZ: 0.65,
    maxZ: 2.15,
  });

  interactables.push({
    id: 'hiding_wardrobe',
    kind: 'wardrobe',
    position: new THREE.Vector3(-3.0, 1.35, 1.4),
    maxDistance: 2.9,
    mesh: wardrobeGroup,
    collected: false,
  });

  // 6. Spare Battery Pickups (2)
  const addBatteryPickup = (id: string, x: number, z: number) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(x, 0.12, z);

    const body = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 14)), ironMat);
    body.rotation.z = Math.PI / 2;
    body.castShadow = true;
    bGroup.add(body);

    const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.078, 0.078, 0.08, 14)), brassMat);
    band.rotation.z = Math.PI / 2;
    band.position.x = 0.05;
    bGroup.add(band);

    const tip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 10)), brassMat);
    tip.rotation.z = Math.PI / 2;
    tip.position.x = 0.13;
    bGroup.add(tip);

    // Subtle glint halo so it is readable at night
    const halo = new THREE.Sprite(
      trackMat(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    halo.scale.set(0.55, 0.55, 1);
    halo.position.y = 0.14;
    bGroup.add(halo);

    group.add(bGroup);
    interactables.push({
      id,
      kind: 'battery',
      position: new THREE.Vector3(x, 0.3, z),
      maxDistance: 2.7,
      mesh: bGroup,
      collected: false,
    });
  };

  addBatteryPickup('battery_courtyard', -6.8, 10.6);
  addBatteryPickup('battery_chamber', 3.2, -2.0);

  // 7. Carved Legend Stone Tablet (Fact vs. Legend journal entry)
  const tabletGroup = new THREE.Group();
  tabletGroup.position.set(-4.35, 0, 7.6);
  tabletGroup.rotation.y = 0.45;
  group.add(tabletGroup);

  const tabPedestal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.5, 0.52)), stoneMat);
  tabPedestal.position.y = 0.25;
  tabPedestal.castShadow = true;
  tabletGroup.add(tabPedestal);

  const tabStele = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 1.15, 0.18)), stoneMat);
  tabStele.position.y = 0.98;
  tabStele.castShadow = true;
  tabletGroup.add(tabStele);

  const tabPlaque = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.58, 0.04)), brassMat);
  tabPlaque.position.set(0, 1.05, 0.1);
  tabletGroup.add(tabPlaque);

  circleColliders.push({ id: 'legend_tablet', x: -4.35, z: 7.6, radius: 0.62 });
  interactables.push({
    id: 'legend_tablet',
    kind: 'tablet',
    position: new THREE.Vector3(-4.35, 1.1, 7.6),
    maxDistance: 2.9,
    mesh: tabletGroup,
    collected: false,
  });

  // 8. BALBAL STONE STATUES (Ancient Turkic/Kyrgyz heritage silhouettes)
  const addBalbal = (x: number, z: number, yaw: number, scale = 1) => {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    b.rotation.y = yaw;
    b.scale.setScalar(scale);

    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.64, 0.24, 0.48)), stoneMat);
    plinth.position.y = 0.12;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    b.add(plinth);

    const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.92, 0.3)), stoneMat);
    torso.position.y = 0.68;
    torso.castShadow = true;
    b.add(torso);

    const head = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.21, 0.34, 10)), stoneMat);
    head.position.y = 1.3;
    head.castShadow = true;
    b.add(head);

    const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.21, 0.22, 0.09, 10)), stoneMat);
    cap.position.y = 1.48;
    b.add(cap);

    // Subtle carved brow ridge
    const brow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.04, 0.08)), stoneMat);
    brow.position.set(0, 1.34, 0.17);
    b.add(brow);

    // Soft contact shadow
    const sh = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.55, 16)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: textures.contactShadow,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        })
      )
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.02;
    b.add(sh);

    group.add(b);
    circleColliders.push({ id: `balbal_${x}_${z}`, x, z, radius: 0.46 * scale });
  };

  addBalbal(-3.8, 12.6, 1.3, 1.08);
  addBalbal(3.8, 12.6, -1.35, 1.0);
  addBalbal(-5.8, 10.6, 1.15, 0.95);
  addBalbal(5.8, 10.4, -1.2, 1.12);
  addBalbal(-7.8, 7.6, 0.95, 1.05);
  addBalbal(7.6, 7.4, -0.95, 0.94);
  addBalbal(-8.8, 2.5, 1.5, 1.02);
  addBalbal(8.9, 2.8, -1.5, 1.15);
  addBalbal(8.4, -3.6, -2.0, 0.96);

  // 9. DISTANT GLOWING YURT (Боз үй — safe checkpoint / heritage visual anchor!)
  const yurtGroup = new THREE.Group();
  yurtGroup.name = 'heritage_yurt';
  yurtGroup.position.set(-13.8, 0, 15.2);
  yurtGroup.rotation.y = 0.92;
  group.add(yurtGroup);

  const feltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.yurtFeltAlbedo,
      roughness: 0.93,
      metalness: 0.02,
    })
  );
  const yurtWall = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 3.3, 2.0, 24)), feltMat);
  yurtWall.position.y = 1.0;
  yurtWall.castShadow = true;
  yurtWall.receiveShadow = true;
  yurtGroup.add(yurtWall);

  const yurtDome = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(3.22, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.44)),
    feltMat
  );
  yurtDome.position.y = 1.9;
  yurtDome.scale.y = 0.68;
  yurtDome.castShadow = true;
  yurtGroup.add(yurtDome);

  // Tunduk crown ring glowing warmly from hearth inside
  const tundukMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4c273,
      emissive: 0xe38f39,
      emissiveIntensity: 1.65,
      roughness: 0.4,
    })
  );
  const tunduk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.68, 0.72, 0.25, 16)), tundukMat);
  tunduk.position.y = 3.92;
  yurtGroup.add(tunduk);

  // Carved wooden doorway (Босого)
  const yurtDoorFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, 1.85, 0.35)), woodMat);
  yurtDoorFrame.position.set(0, 0.92, 3.12);
  yurtGroup.add(yurtDoorFrame);
  const yurtDoorGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 1.55, 0.08)), tundukMat);
  yurtDoorGlow.position.set(0, 0.85, 3.28);
  yurtGroup.add(yurtDoorGlow);

  circleColliders.push({ id: 'yurt', x: -13.8, z: 15.2, radius: 3.5 });

  // 10. Courtyard Iron Braziers / Lantern Sconces (3 warm pools vs cool moon!)
  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffc978,
    })
  );
  const addLanternPost = (x: number, z: number, withLight: boolean) => {
    const postGroup = new THREE.Group();
    postGroup.position.set(x, 0, z);

    const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.26, 0.24, 8)), stoneMat);
    base.position.y = 0.12;
    postGroup.add(base);

    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 2.35, 8)), ironMat);
    pole.position.y = 1.28;
    pole.castShadow = true;
    postGroup.add(pole);

    const cage = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.14, 0.34, 6)), ironMat);
    cage.position.y = 2.52;
    postGroup.add(cage);

    const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.28, 0.2, 6)), ironMat);
    cap.position.y = 2.78;
    postGroup.add(cap);

    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 10, 10)), flameMat);
    bulb.position.y = 2.52;
    postGroup.add(bulb);

    // Atmospheric warm amber halo sprite bleeding into night mist
    const halo = new THREE.Sprite(
      trackMat(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    halo.scale.set(2.2, 2.2, 1);
    halo.position.y = 2.52;
    postGroup.add(halo);

    group.add(postGroup);

    if (withLight) {
      const pLight = new THREE.PointLight(0xffa94d, 8.5, 18, 1.8);
      pLight.position.set(x, 2.55, z);
      group.add(pLight);
      lanternLights.push(pLight);
    }

    circleColliders.push({ id: `lantern_${x}_${z}`, x, z, radius: 0.32 });
  };

  addLanternPost(-2.6, 6.2, true);
  addLanternPost(2.6, 6.2, true);
  addLanternPost(-9.2, 14.5, true); // beside yurt

  // Stepped broken brick ruin wall remnants with scattered rubble along outer flanks
  for (const [rx, rz, rotY, flip] of [
    [-11.2, 6.8, 0.32, 1],
    [11.0, 6.2, -0.38, -1],
  ]) {
    const ruinGroup = new THREE.Group();
    ruinGroup.position.set(rx, 0, rz);
    ruinGroup.rotation.y = rotY;
    const segments = [
      { ox: -1.7 * flip, w: 1.6, h: 1.65, d: 0.72 },
      { ox: -0.2 * flip, w: 1.5, h: 1.15, d: 0.68 },
      { ox: 1.2 * flip, w: 1.35, h: 0.72, d: 0.65 },
      { ox: 2.2 * flip, w: 0.85, h: 0.42, d: 0.62 },
    ];
    for (const seg of segments) {
      const block = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(seg.w, seg.h, seg.d)), darkBrickMat);
      block.position.set(seg.ox, seg.h / 2, 0);
      block.castShadow = true;
      block.receiveShadow = true;
      ruinGroup.add(block);
    }
    // Fallen brick rubble around base
    for (let r = 0; r < 6; r++) {
      const rub = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.38 + (r % 2) * 0.14, 0.22, 0.26)),
        brickMat
      );
      rub.position.set((r - 2.5) * 0.85, 0.11, (r % 2 === 0 ? 0.58 : -0.52) * flip);
      rub.rotation.set(0.08, r * 0.7, (r % 2) * 0.12);
      ruinGroup.add(rub);
    }
    group.add(ruinGroup);
  }

  // Patrol waypoints covering courtyard + tower sanctuary (all verified open paths!)
  const patrolWaypoints: Vec2[] = [
    { x: 0.2, z: 0.6 },     // Inside Burana chamber (near altar & wardrobe!)
    { x: 0.0, z: 6.8 },     // Just outside main arch
    { x: 6.8, z: 6.5 },     // East balbal grove
    { x: 6.2, z: 12.2 },    // South-east courtyard
    { x: -6.4, z: 11.4 },   // West balbals
    { x: -5.4, z: 6.4 },    // Near stone legend tablet
  ];

  const update = (dt: number, elapsed: number) => {
    void dt;
    // Animate warm lantern flicker
    lanternLights.forEach((light, i) => {
      light.intensity = 8.2 + Math.sin(elapsed * 5.2 + i * 2.1) * 0.75 + Math.cos(elapsed * 11.4 + i) * 0.35;
    });
    // Gentle levitating rotation for the Albasty hair strand
    if (hairStrandGroup.visible) {
      hairStrandGroup.position.y = 1.32 + Math.sin(elapsed * 2.2) * 0.08;
      hairStrandGroup.rotation.y = elapsed * 0.65;
      hairGlowLight.intensity = 2.9 + Math.sin(elapsed * 3.4) * 0.6;
    }
    // Gentle bob on uncollected spare batteries
    for (const item of interactables) {
      if (item.kind === 'battery' && !item.collected) {
        item.mesh.position.y = 0.14 + Math.sin(elapsed * 2.4 + item.position.x) * 0.03;
        item.mesh.rotation.y = elapsed * 0.9;
      }
    }
  };

  return {
    group,
    wallBoxes,
    circleColliders,
    worldRadius: 25.5,
    patrolWaypoints,
    wardrobeHidePos: new THREE.Vector3(-3.45, 1.46, 1.4),
    wardrobeHideYaw: -Math.PI / 2, // facing +X into the chamber
    wardrobeExitPos: new THREE.Vector3(-2.1, 0, 1.4),
    wardrobeFrontVec: { x: -2.1, z: 1.4 },
    wardrobeDoorLeft,
    wardrobeDoorRight,
    interactables,
    lanternLights,
    hairStrandGroup,
    hairGlowLight,
    update,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
