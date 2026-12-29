import * as THREE from 'three';
import { AlbastyState } from './types';
import { BuranaTexturePack } from './textures';

export interface AlbastyRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  jawPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  eyeMeshes: THREE.Mesh[];
  hairVeil: THREE.Group;
  updateAnimation: (dt: number, state: AlbastyState | 'screamer', elapsed: number) => void;
  dispose: () => void;
}

// High-contrast painted horror face texture (gaunt corpse-pale skin, blackened sockets, blood-streaked cheeks, dark gaping mouth!)
function buildAlbastyFaceTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Ashen corpse skin base
  const skinGrad = ctx.createRadialGradient(256, 230, 30, 256, 256, 265);
  skinGrad.addColorStop(0, '#c8c4b8');
  skinGrad.addColorStop(0.6, '#96938a');
  skinGrad.addColorStop(1, '#3a3834');
  ctx.fillStyle = skinGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle grime & cracked veins
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 2 + Math.random() * 14;
    ctx.fillStyle = `rgba(38,32,30,${0.04 + Math.random() * 0.08})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hollow sunken cheekbones
  for (const sx of [-1, 1]) {
    const cx = 256 + sx * 102;
    const g = ctx.createRadialGradient(cx, 290, 8, cx, 290, 72);
    g.addColorStop(0, 'rgba(18,14,16,0.68)');
    g.addColorStop(1, 'rgba(18,14,16,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, 290, 72, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep blackened eye sockets + vertical dark tear stains
  for (const sx of [-1, 1]) {
    const ex = 256 + sx * 68;
    const ey = 205;
    // Tear stain running down cheek
    const tearGrad = ctx.createLinearGradient(ex, ey, ex, ey + 150);
    tearGrad.addColorStop(0, 'rgba(12,6,8,0.82)');
    tearGrad.addColorStop(0.5, 'rgba(42,10,12,0.45)');
    tearGrad.addColorStop(1, 'rgba(42,10,12,0)');
    ctx.fillStyle = tearGrad;
    ctx.fillRect(ex - 16, ey + 10, 32, 145);

    const sg = ctx.createRadialGradient(ex, ey, 12, ex, ey, 56);
    sg.addColorStop(0, 'rgba(4,2,3,0.99)');
    sg.addColorStop(0.58, 'rgba(12,6,8,0.88)');
    sg.addColorStop(1, 'rgba(12,6,8,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 54, 48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Terrifying pinpoint glowing pupil locked in exact socket center
    const pg = ctx.createRadialGradient(ex, ey, 1.5, ex, ey, 15);
    pg.addColorStop(0, '#fff7e0');
    pg.addColorStop(0.35, '#ff7d38');
    pg.addColorStop(1, 'rgba(255,60,20,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(ex, ey, 15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Thin sunken nasal shadow
  ctx.fillStyle = 'rgba(20,16,16,0.65)';
  ctx.beginPath();
  ctx.ellipse(244, 278, 8, 16, -0.18, 0, Math.PI * 2);
  ctx.ellipse(268, 278, 8, 16, 0.18, 0, Math.PI * 2);
  ctx.fill();

  // Screaming hollow stretched mouth painted organically with crimson corners & jagged dark interior
  const mouthGrad = ctx.createRadialGradient(256, 368, 8, 256, 368, 74);
  mouthGrad.addColorStop(0, '#0a0102');
  mouthGrad.addColorStop(0.6, '#260406');
  mouthGrad.addColorStop(1, 'rgba(65,12,14,0)');
  ctx.fillStyle = mouthGrad;
  ctx.beginPath();
  ctx.ellipse(256, 368, 56, 78, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cracked lips & vertical stretch creases around mouth
  ctx.strokeStyle = 'rgba(30,8,8,0.65)';
  ctx.lineWidth = 3;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(256 + i * 16, 300);
    ctx.lineTo(256 + i * 14, 326);
    ctx.stroke();
  }

  // Upper & lower needle teeth painted inside dark mouth
  ctx.fillStyle = '#ddd4c0';
  for (let i = -4; i <= 4; i++) {
    const tx = 256 + i * 9.5;
    ctx.beginPath();
    ctx.moveTo(tx - 3.5, 316);
    ctx.lineTo(tx, 344 + (Math.abs(i) % 2) * 5);
    ctx.lineTo(tx + 3.5, 316);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(tx - 3, 418);
    ctx.lineTo(tx, 392 - (Math.abs(i) % 2) * 4);
    ctx.lineTo(tx + 3, 418);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Emissive mask lighting only her pinpoint pupils inside the hollow dark sockets
function buildAlbastyEyeEmissiveTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  for (const sx of [-1, 1]) {
    const ex = 128 + sx * 34;
    const ey = 102.5;
    const pg = ctx.createRadialGradient(ex, ey, 1, ex, ey, 9);
    pg.addColorStop(0, '#fff0c8');
    pg.addColorStop(0.45, '#ff5b24');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(ex, ey, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Frayed tattered burial shroud texture with dark weathered streaks & dried crimson bottom hem
function buildShroudTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2a2422');
  g.addColorStop(0.25, '#19181a');
  g.addColorStop(0.75, '#0e0f12');
  g.addColorStop(1, '#240b0a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Vertical fabric folds & grime streaks
  for (let x = 0; x < w; x += 4) {
    const shade = Math.floor(14 + Math.sin(x * 0.25) * 14 + Math.random() * 14);
    ctx.fillStyle = `rgba(${shade},${shade},${shade + 2},0.4)`;
    ctx.fillRect(x, 0, 3, h);
  }
  // Subtle dusty Kyrgyz trim band near shoulder line
  ctx.fillStyle = 'rgba(78,28,24,0.65)';
  ctx.fillRect(0, 38, w, 26);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function createAlbastyModel(textures: BuranaTexturePack): AlbastyRig {
  const root = new THREE.Group();
  root.name = 'albasty_root';

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0;
  root.add(bodyPivot);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const faceTex = buildAlbastyFaceTexture();
  const faceEmissiveTex = buildAlbastyEyeEmissiveTexture();
  const shroudTex = buildShroudTexture();
  extraTextures.push(faceTex, faceEmissiveTex, shroudTex);

  // Contact shadow disc grounded under floating robe
  const shadowGeo = trackGeo(new THREE.CircleGeometry(0.84, 24));
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.018;
  root.add(shadowDisc);

  // Materials — matte rotting burial shroud, matte messy jet-black hair, gaunt painted skin
  const cloakMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: shroudTex,
      roughness: 0.96,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const mantleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x221918,
      roughness: 0.94,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })
  );
  const faceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: faceTex,
      emissive: 0xffffff,
      emissiveMap: faceEmissiveTex,
      emissiveIntensity: 3.8,
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa096,
      roughness: 0.74,
      metalness: 0.02,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0d0c0e,
      roughness: 0.94,
      metalness: 0.03,
      side: THREE.DoubleSide,
    })
  );
  const silverCombMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9dde2,
      roughness: 0.22,
      metalness: 0.94,
      emissive: 0x262b33,
      emissiveIntensity: 0.3,
    })
  );
  const eyeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffb26b,
    })
  );

  // Subtle dread red glow inside her chest so she reads eerily in dark stone shadows
  const auraLight = new THREE.PointLight(0x881c14, 2.0, 5.8, 1.8);
  auraLight.position.set(0, 1.75, 0.35);
  bodyPivot.add(auraLight);

  // 1. Sculpted vertex-wrinkled tattered burial robe (organic folds, NO fence planks!)
  const skirtPoints = [
    new THREE.Vector2(0.62, 0.02),
    new THREE.Vector2(0.5, 0.38),
    new THREE.Vector2(0.36, 0.85),
    new THREE.Vector2(0.26, 1.28),
    new THREE.Vector2(0.22, 1.54),
    new THREE.Vector2(0.3, 1.7),
    new THREE.Vector2(0.11, 1.82),
  ];
  const skirtGeo = trackGeo(new THREE.LatheGeometry(skirtPoints, 28));
  const posAttr = skirtGeo.getAttribute('position');
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const angle = Math.atan2(z, x);
    const fold = 1 + Math.sin(angle * 7 + y * 2.2) * 0.09 + Math.cos(angle * 5 - y * 3.1) * 0.06;
    posAttr.setX(i, x * fold);
    posAttr.setZ(i, z * fold);
    if (y < 0.14) {
      posAttr.setY(i, y + Math.sin(angle * 9) * 0.09);
    }
  }
  skirtGeo.computeVertexNormals();
  const skirt = new THREE.Mesh(skirtGeo, cloakMat);
  bodyPivot.add(skirt);

  // 2. Draped dark tattered shawl curving softly over hunched shoulders
  const shawlPoints = [
    new THREE.Vector2(0.46, 0.0),
    new THREE.Vector2(0.38, 0.18),
    new THREE.Vector2(0.31, 0.34),
    new THREE.Vector2(0.14, 0.42),
  ];
  const shawlGeo = trackGeo(new THREE.LatheGeometry(shawlPoints, 22));
  const shawlPos = shawlGeo.getAttribute('position');
  for (let i = 0; i < shawlPos.count; i++) {
    const x = shawlPos.getX(i);
    const y = shawlPos.getY(i);
    const z = shawlPos.getZ(i);
    const angle = Math.atan2(z, x);
    const wave = Math.sin(angle * 6) * 0.045;
    shawlPos.setX(i, x * (1 + wave));
    shawlPos.setZ(i, z * (1 + wave));
    if (y < 0.08) shawlPos.setY(i, y + Math.cos(angle * 8) * 0.05);
  }
  shawlGeo.computeVertexNormals();
  const shawl = new THREE.Mesh(shawlGeo, mantleMat);
  shawl.position.y = 1.44;
  bodyPivot.add(shawl);

  // 3. Sculpted Head with high-contrast painted horror face facing +Z!
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.88, 0.06);
  bodyPivot.add(headPivot);

  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.085, 0.24, 10)), skinMat);
  neck.position.y = -0.02;
  headPivot.add(neck);

  // Rotate sphere so UV center faces directly forward (+Z) where players look!
  const skullGeo = trackGeo(new THREE.SphereGeometry(0.168, 22, 18));
  skullGeo.scale(0.84, 1.18, 0.94);
  const skull = new THREE.Mesh(skullGeo, faceMat);
  skull.position.y = 0.17;
  skull.rotation.y = -Math.PI / 2;
  headPivot.add(skull);

  // Keep eyeMeshes array empty (glowing pinpoint pupils are UV-locked inside the painted sockets!)
  const eyeMeshes: THREE.Mesh[] = [];

  // Subtle jaw pivot (organic head tilt only)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.05, 0.08);
  headPivot.add(jawPivot);

  // 4. Natural MATTE Draped Hair Veil — lifted high above forehead so full terrifying face reads cleanly!
  const hairVeil = new THREE.Group();
  hairVeil.position.set(0, 0.34, -0.025);
  headPivot.add(hairVeil);

  // Matte scalp dome covering only the top/back crown (never masking the eye sockets!)
  const crownGeo = trackGeo(new THREE.SphereGeometry(0.172, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.44));
  crownGeo.scale(0.92, 0.96, 0.98);
  const crown = new THREE.Mesh(crownGeo, hairMat);
  crown.position.y = -0.1;
  crown.rotation.x = -0.22; // tilted slightly backward to expose forehead & eyes
  hairVeil.add(crown);

  // Organic tapered hair locks anchored at the scalp (base at y = 0, tip hangs DOWN to -length!)
  const createHairLock = (radiusTop: number, length: number) => {
    const g = trackGeo(new THREE.ConeGeometry(radiusTop, length, 6, 2));
    g.rotateX(Math.PI);
    g.translate(0, -length / 2, 0);
    return g;
  };

  // Flowing curtain draped behind ears & down the back so cheeks, blackened eyes & screaming teeth stay menacingly visible!
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const angle = Math.PI * 0.46 + t * Math.PI * 1.08;
    const len = 0.88 + (i % 3) * 0.16;
    const lock = new THREE.Mesh(createHairLock(0.044, len), hairMat);
    const r = 0.132;
    lock.position.set(Math.sin(angle) * r, -0.08, Math.cos(angle) * r);
    lock.rotation.y = angle;
    lock.rotation.x = 0.08 + (i % 2) * 0.04;
    lock.rotation.z = (t - 0.5) * 0.08;
    hairVeil.add(lock);
  }

  // 5. Elongated skeletal clawed arms clutching the silver comb
  const sleeveGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.095, 0.68, 10));
  const handGeo = trackGeo(new THREE.BoxGeometry(0.062, 0.14, 0.032));
  const clawGeo = trackGeo(new THREE.ConeGeometry(0.01, 0.18, 5));

  const addClawedHand = (parent: THREE.Group, isRight: boolean) => {
    const palm = new THREE.Mesh(handGeo, skinMat);
    palm.position.set(0, -0.7, 0.03);
    parent.add(palm);

    for (let f = -1.5; f <= 1.5; f += 1) {
      const claw = new THREE.Mesh(clawGeo, skinMat);
      claw.position.set(f * 0.017, -0.83, 0.042);
      claw.rotation.x = Math.PI + 0.2;
      claw.rotation.z = (isRight ? -0.06 : 0.06) * f;
      parent.add(claw);
    }
  };

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.29, 1.66, 0.04);
  bodyPivot.add(leftArmPivot);
  const leftSleeve = new THREE.Mesh(sleeveGeo, cloakMat);
  leftSleeve.position.y = -0.3;
  leftArmPivot.add(leftSleeve);
  addClawedHand(leftArmPivot, false);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.29, 1.66, 0.04);
  bodyPivot.add(rightArmPivot);
  const rightSleeve = new THREE.Mesh(sleeveGeo, cloakMat);
  rightSleeve.position.y = -0.3;
  rightArmPivot.add(rightSleeve);
  addClawedHand(rightArmPivot, true);

  // Gleaming bone/silver comb in right claw
  const combGroup = new THREE.Group();
  combGroup.position.set(-0.02, -0.78, 0.1);
  combGroup.rotation.set(0.4, 0.2, 1.2);
  const spine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.035, 0.018)), silverCombMat);
  combGroup.add(spine);
  const toothCGeo = trackGeo(new THREE.BoxGeometry(0.01, 0.065, 0.012));
  for (let t = -4; t <= 4; t++) {
    const tooth = new THREE.Mesh(toothCGeo, silverCombMat);
    tooth.position.set(t * 0.022, -0.042, 0);
    combGroup.add(tooth);
  }
  rightArmPivot.add(combGroup);

  const updateAnimation = (dt: number, state: AlbastyState | 'screamer', elapsed: number) => {
    void dt;
    if (state === 'screamer') {
      // Violent jumpscare shriek inches from player!
      bodyPivot.position.y = Math.sin(elapsed * 45) * 0.04;
      bodyPivot.rotation.x = 0.05;
      headPivot.rotation.set(
        Math.sin(elapsed * 52) * 0.09,
        Math.sin(elapsed * 61) * 0.12,
        Math.cos(elapsed * 43) * 0.18
      );
      jawPivot.position.y = 0.015 + Math.sin(elapsed * 48) * 0.015;
      rightArmPivot.rotation.set(-1.62 + Math.sin(elapsed * 38) * 0.16, -0.26, -0.18);
      leftArmPivot.rotation.set(-1.58 + Math.cos(elapsed * 38) * 0.16, 0.26, 0.18);
      eyeMat.color.setHex(0xffe6d1);
      auraLight.color.setHex(0xff2c18);
      auraLight.intensity = 9.0 + Math.sin(elapsed * 48) * 3.5;
      hairVeil.rotation.z = Math.sin(elapsed * 34) * 0.1;
      return;
    }

    const bobAmp = state === 'chase' ? 0.08 : 0.045;
    const bobFreq = state === 'chase' ? 6.4 : 1.7;
    bodyPivot.position.y = Math.sin(elapsed * bobFreq) * bobAmp + 0.02;
    jawPivot.position.y = 0.05;

    if (state === 'combing') {
      bodyPivot.rotation.x = 0.12;
      headPivot.rotation.set(0.18, Math.sin(elapsed * 1.1) * 0.26, 0.3);
      const stroke = Math.sin(elapsed * 2.9);
      rightArmPivot.rotation.set(-1.45 + stroke * 0.42, 0.2, -0.35);
      leftArmPivot.rotation.set(-0.35, 0, 0.18);
      eyeMat.color.setHex(0xffa459);
      auraLight.color.setHex(0x88241a);
      auraLight.intensity = 2.2;
      hairVeil.rotation.z = stroke * 0.045;
    } else if (state === 'chase') {
      bodyPivot.rotation.x = 0.26;
      headPivot.rotation.set(
        -0.14 + Math.sin(elapsed * 28) * 0.06,
        Math.sin(elapsed * 22) * 0.1,
        Math.sin(elapsed * 19) * 0.15
      );
      jawPivot.position.y = 0.025;
      rightArmPivot.rotation.set(-1.58 + Math.sin(elapsed * 14) * 0.18, -0.18, -0.15);
      leftArmPivot.rotation.set(-1.55 + Math.cos(elapsed * 14) * 0.18, 0.18, 0.15);
      eyeMat.color.setHex(0xff5236);
      auraLight.color.setHex(0xb82214);
      auraLight.intensity = 4.6;
      hairVeil.rotation.z = Math.sin(elapsed * 18) * 0.09;
    } else {
      bodyPivot.rotation.x = 0.08;
      headPivot.rotation.set(0.06, Math.sin(elapsed * 1.0) * 0.22, Math.sin(elapsed * 0.7) * 0.14);
      rightArmPivot.rotation.set(-0.62 + Math.sin(elapsed * 1.4) * 0.16, 0, -0.18);
      leftArmPivot.rotation.set(-0.18 + Math.cos(elapsed * 1.4) * 0.12, 0, 0.1);
      eyeMat.color.setHex(0xf6b05c);
      auraLight.color.setHex(0x741e18);
      auraLight.intensity = 1.7;
      hairVeil.rotation.z = Math.sin(elapsed * 1.5) * 0.025;
    }
  };

  return {
    root,
    bodyPivot,
    headPivot,
    jawPivot,
    rightArmPivot,
    leftArmPivot,
    eyeMeshes,
    hairVeil,
    updateAnimation,
    dispose: () => {
      extraTextures.forEach((t) => t.dispose());
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
