import * as THREE from 'three';
import { BuranaTexturePack } from './textures';

export type JezAnimState = 'sleep' | 'patrol' | 'investigate' | 'chase' | 'peek' | 'screamer';

export interface JezTyrmakRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftClawGroup: THREE.Group;
  rightClawGroup: THREE.Group;
  beltShard: THREE.Group;
  auraLight: THREE.PointLight;
  setBeltShardVisible: (visible: boolean) => void;
  updateAnimation: (dt: number, state: JezAnimState, elapsed: number) => void;
  dispose: () => void;
}

function buildJezFaceTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Pale weathered bronze-ash complexion
  const skin = ctx.createRadialGradient(256, 232, 26, 256, 256, 265);
  skin.addColorStop(0, '#c2b39c');
  skin.addColorStop(0.58, '#8d7d69');
  skin.addColorStop(1, '#2d251f');
  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, size, size);

  // Gaunt sunken cheekbone shadows
  for (const sx of [-1, 1]) {
    const cx = 256 + sx * 96;
    const g = ctx.createRadialGradient(cx, 294, 8, cx, 294, 68);
    g.addColorStop(0, 'rgba(20,14,12,0.72)');
    g.addColorStop(1, 'rgba(20,14,12,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, 294, 68, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep kohl-blackened sockets with glowing pinpoint copper pupils
  for (const sx of [-1, 1]) {
    const ex = 256 + sx * 66;
    const ey = 212;
    const sg = ctx.createRadialGradient(ex, ey, 10, ex, ey, 54);
    sg.addColorStop(0, 'rgba(5,3,3,0.99)');
    sg.addColorStop(0.62, 'rgba(18,9,8,0.88)');
    sg.addColorStop(1, 'rgba(18,9,8,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 52, 42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fine vertical metallic-copper tear streak
    const tg = ctx.createLinearGradient(ex, ey + 18, ex, ey + 132);
    tg.addColorStop(0, 'rgba(105,48,24,0.78)');
    tg.addColorStop(1, 'rgba(105,48,24,0)');
    ctx.fillStyle = tg;
    ctx.fillRect(ex - 7, ey + 18, 14, 114);

    const pg = ctx.createRadialGradient(ex, ey, 1, ex, ey, 14);
    pg.addColorStop(0, '#fff2c8');
    pg.addColorStop(0.4, '#e07b39');
    pg.addColorStop(1, 'rgba(224,123,57,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(ex, ey, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Narrow nose shadow
  ctx.fillStyle = 'rgba(22,15,12,0.72)';
  ctx.beginPath();
  ctx.ellipse(244, 282, 7, 14, -0.18, 0, Math.PI * 2);
  ctx.ellipse(268, 282, 7, 14, 0.18, 0, Math.PI * 2);
  ctx.fill();

  // Wide eerie closed-to-snarling smile stained dark copper-rust
  ctx.strokeStyle = '#1b0907';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(192, 356);
  ctx.quadraticCurveTo(256, 392, 320, 356);
  ctx.stroke();

  ctx.fillStyle = '#38100a';
  ctx.beginPath();
  ctx.ellipse(256, 368, 48, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Glinting narrow brass-stained teeth
  ctx.fillStyle = '#cfc0a0';
  for (let i = -3; i <= 3; i++) {
    const tx = 256 + i * 11;
    ctx.beginPath();
    ctx.moveTo(tx - 3.5, 352);
    ctx.lineTo(tx, 372);
    ctx.lineTo(tx + 3.5, 352);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildJezEyeEmissiveTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  for (const sx of [-1, 1]) {
    const ex = 128 + sx * 33;
    const ey = 106;
    const pg = ctx.createRadialGradient(ex, ey, 1, ex, ey, 9);
    pg.addColorStop(0, '#ffe8b0');
    pg.addColorStop(0.42, '#c86022');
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

function buildChapanRobeTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Dark oxblood-charcoal wool chapan robe
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2e1615');
  g.addColorStop(0.35, '#1d1212');
  g.addColorStop(0.82, '#120d0d');
  g.addColorStop(1, '#2a110e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Woven vertical wool folds
  for (let x = 0; x < w; x += 4) {
    const s = Math.floor(10 + Math.sin(x * 0.24) * 10);
    ctx.fillStyle = `rgba(${s + 8},${s},${s},0.35)`;
    ctx.fillRect(x, 0, 3, h);
  }

  // Dusty copper/gold Kyrgyz geometric border along collar & bottom hem
  ctx.fillStyle = 'rgba(156,98,48,0.62)';
  ctx.fillRect(0, 34, w, 18);
  ctx.fillRect(0, h - 54, w, 16);
  ctx.strokeStyle = 'rgba(204,142,74,0.55)';
  ctx.lineWidth = 3;
  for (let x = 0; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, h - 46);
    ctx.lineTo(x + 16, h - 60);
    ctx.lineTo(x + 32, h - 46);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * Composite procedural 3D model of Жез тырмак (Jez Tyrmak) — the Kyrgyz
 * folklore woman with long gleaming copper claws hidden inside wide sleeves,
 * dark wool chapan robe, tall draped headscarf veil, gaunt painted face,
 * and the stolen crimson Tunduk fragment hanging from her leather waist belt.
 */
export function createJezTyrmakModel(textures: BuranaTexturePack): JezTyrmakRig {
  const root = new THREE.Group();
  root.name = 'jez_tyrmak_root';

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const extraTex: THREE.Texture[] = [];

  const tg = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const tm = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const faceTex = buildJezFaceTexture();
  const eyeTex = buildJezEyeEmissiveTexture();
  const robeTex = buildChapanRobeTexture();
  extraTex.push(faceTex, eyeTex, robeTex);

  // Soft grounded contact shadow
  const shadow = new THREE.Mesh(
    tg(new THREE.CircleGeometry(0.76, 22)),
    tm(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    )
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  root.add(shadow);

  // PBR materials with clear roughness/metalness contrast (matte felt vs gleaming copper claws)
  const robeMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: robeTex,
      roughness: 0.96,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const shawlMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#1b1414',
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const faceMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: faceTex,
      emissive: 0xffffff,
      emissiveMap: eyeTex,
      emissiveIntensity: 3.4,
      roughness: 0.78,
      metalness: 0.04,
    })
  );
  const skinMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#8f7f6d',
      roughness: 0.76,
      metalness: 0.02,
    })
  );
  const copperClawMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#d47c45',
      roughness: 0.22,
      metalness: 0.92,
      emissive: '#3d1606',
      emissiveIntensity: 0.35,
    })
  );
  const leatherMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#2b1b13',
      roughness: 0.85,
      metalness: 0.06,
    })
  );
  const brassMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#c99345',
      roughness: 0.3,
      metalness: 0.88,
    })
  );
  const redTundukMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#ad241c',
      roughness: 0.54,
      metalness: 0.06,
      emissive: '#3b0a06',
      emissiveIntensity: 0.45,
    })
  );

  // Subtle warm copper dread glow so her silhouette reads chillingly in dim stone corridors
  const auraLight = new THREE.PointLight('#9e3c16', 1.5, 5.2, 1.8);
  auraLight.position.set(0, 1.65, 0.32);
  bodyPivot.add(auraLight);

  // 1. Long sculpted wool chapan robe (LatheGeometry with organic drapery folds)
  const robePts = [
    new THREE.Vector2(0.56, 0.01),
    new THREE.Vector2(0.46, 0.36),
    new THREE.Vector2(0.35, 0.84),
    new THREE.Vector2(0.26, 1.18), // cinched at waist belt
    new THREE.Vector2(0.24, 1.44),
    new THREE.Vector2(0.32, 1.66), // broad shoulders
    new THREE.Vector2(0.12, 1.78),
  ];
  const robeGeo = tg(new THREE.LatheGeometry(robePts, 24));
  const rp = robeGeo.getAttribute('position');
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i);
    const y = rp.getY(i);
    const z = rp.getZ(i);
    const ang = Math.atan2(z, x);
    const fold = 1 + Math.sin(ang * 8 + y * 2.4) * 0.075 + Math.cos(ang * 5 - y * 1.9) * 0.04;
    rp.setX(i, x * fold);
    rp.setZ(i, z * fold);
  }
  robeGeo.computeVertexNormals();
  bodyPivot.add(new THREE.Mesh(robeGeo, robeMat));

  // 2. Heavy dark waist belt + hammered copper clasp + Shard 4 (the 4th Tunduk fragment!)
  const belt = new THREE.Mesh(tg(new THREE.TorusGeometry(0.275, 0.036, 8, 22)), leatherMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 1.12;
  bodyPivot.add(belt);

  const beltClasp = new THREE.Mesh(tg(new THREE.BoxGeometry(0.11, 0.1, 0.05)), brassMat);
  beltClasp.position.set(0, 1.12, 0.285);
  bodyPivot.add(beltClasp);

  // Gleaming miniature red Tunduk diagonal quadrant strapped to her left hip
  const beltShard = new THREE.Group();
  beltShard.scale.setScalar(1.35);
  beltShard.position.set(-0.29, 1.05, 0.14);
  beltShard.rotation.set(0.2, -0.8, 0.35);
  const shardArc = new THREE.Mesh(
    tg(new THREE.TorusGeometry(0.19, 0.02, 8, 16, Math.PI / 2 - 0.04)),
    redTundukMat
  );
  shardArc.rotation.z = Math.PI / 4;
  beltShard.add(shardArc);
  for (const ry of [-0.032, 0, 0.032]) {
    const rod = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.009, 0.009, 0.19, 6)), redTundukMat);
    rod.position.set(0.08, 0.08 + ry * 0.7, 0);
    rod.rotation.z = -Math.PI / 4;
    beltShard.add(rod);
  }
  const shardTie = new THREE.Mesh(tg(new THREE.BoxGeometry(0.095, 0.028, 0.022)), redTundukMat);
  shardTie.position.set(0.09, 0.09, 0.01);
  shardTie.rotation.z = Math.PI / 4;
  beltShard.add(shardTie);
  const shardGlow = new THREE.PointLight('#ffbd62', 2.2, 3.4, 1.7);
  shardGlow.position.set(0.06, 0.08, 0.18);
  beltShard.add(shardGlow);
  bodyPivot.add(beltShard);

  // 3. Draped shoulder shawl
  const shawlPts = [
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.36, 0.16),
    new THREE.Vector2(0.28, 0.32),
    new THREE.Vector2(0.14, 0.38),
  ];
  const shawl = new THREE.Mesh(tg(new THREE.LatheGeometry(shawlPts, 20)), shawlMat);
  shawl.position.y = 1.42;
  bodyPivot.add(shawl);

  // 4. Head + gaunt painted face + traditional draped headscarf veil
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.82, 0.04);
  bodyPivot.add(headPivot);

  const neck = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.055, 0.082, 0.22, 10)), skinMat);
  neck.position.y = -0.02;
  headPivot.add(neck);

  const skullGeo = tg(new THREE.SphereGeometry(0.16, 20, 16));
  skullGeo.scale(0.84, 1.16, 0.94);
  const skull = new THREE.Mesh(skullGeo, faceMat);
  skull.position.y = 0.16;
  skull.rotation.y = -Math.PI / 2;
  headPivot.add(skull);

  // Tall layered dark headscarf (elechek-inspired silhouette framing face)
  const scarfTop = new THREE.Mesh(
    tg(new THREE.CylinderGeometry(0.145, 0.165, 0.19, 14)),
    shawlMat
  );
  scarfTop.position.set(0, 0.3, -0.02);
  scarfTop.rotation.x = -0.14;
  headPivot.add(scarfTop);

  const scarfBack = new THREE.Mesh(
    tg(new THREE.SphereGeometry(0.185, 16, 12, Math.PI * 0.15, Math.PI * 0.7, 0.18, Math.PI * 0.65)),
    shawlMat
  );
  scarfBack.position.set(0, 0.16, -0.03);
  scarfBack.rotation.y = -Math.PI / 2;
  headPivot.add(scarfBack);

  const scarfTrim = new THREE.Mesh(tg(new THREE.TorusGeometry(0.158, 0.016, 6, 18)), brassMat);
  scarfTrim.position.set(0, 0.26, 0.02);
  scarfTrim.rotation.x = Math.PI / 2 - 0.14;
  headPivot.add(scarfTrim);

  // 5. WIDE DRAPING SLEEVES concealing 5 curved elongated gleaming COPPER CLAWS per hand!
  const buildClawedArm = (isRight: boolean) => {
    const armPivot = new THREE.Group();
    const sx = isRight ? 1 : -1;
    armPivot.position.set(sx * 0.3, 1.63, 0.04);

    // Upper narrow shoulder to huge wide draped sleeve cuff that hides claws during patrol/sleep
    const sleeve = new THREE.Mesh(
      tg(new THREE.CylinderGeometry(0.068, 0.155, 0.76, 12)),
      robeMat
    );
    sleeve.position.set(0, -0.34, 0);
    armPivot.add(sleeve);

    const cuffTrim = new THREE.Mesh(tg(new THREE.TorusGeometry(0.15, 0.015, 6, 14)), brassMat);
    cuffTrim.rotation.x = Math.PI / 2;
    cuffTrim.position.set(0, -0.71, 0);
    armPivot.add(cuffTrim);

    // Sliding claw assembly (retracts up inside sleeve at y=-0.42, extends frighteningly out to y=-0.76!)
    const clawGroup = new THREE.Group();
    clawGroup.position.set(0, -0.44, 0.02);

    const palm = new THREE.Mesh(tg(new THREE.BoxGeometry(0.085, 0.13, 0.036)), skinMat);
    palm.position.set(0, -0.04, 0);
    clawGroup.add(palm);

    // Five long curved razor-thin copper talons crafted via CatmullRomCurve3 + TubeGeometry!
    for (let f = -2; f <= 2; f++) {
      const fx = f * 0.021;
      const len = f === 0 ? 0.36 : Math.abs(f) === 1 ? 0.32 : 0.25;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(fx, -0.09, 0),
        new THREE.Vector3(fx * 1.15, -0.09 - len * 0.55, 0.035),
        new THREE.Vector3(fx * 1.05, -0.09 - len, 0.12),
      ]);
      const talonGeo = tg(new THREE.TubeGeometry(curve, 8, 0.0085, 6, false));
      const talon = new THREE.Mesh(talonGeo, copperClawMat);
      clawGroup.add(talon);
    }

    armPivot.add(clawGroup);
    bodyPivot.add(armPivot);
    return { armPivot, clawGroup };
  };

  const left = buildClawedArm(false);
  const right = buildClawedArm(true);

  // Smoothed state blend variables
  let clawExtend = 0; // 0 = hidden inside sleeves, 1 = fully extended razor copper claws
  let bodyHeight = 0;
  let torsoLean = 0;
  let armRaiseL = -0.15;
  let armRaiseR = -0.15;

  const updateAnimation = (dt: number, state: JezAnimState, elapsed: number) => {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    if (state === 'screamer') {
      clawExtend = THREE.MathUtils.damp(clawExtend, 1.0, 22, safeDt);
      bodyHeight = THREE.MathUtils.damp(bodyHeight, 0.06, 18, safeDt);
      torsoLean = 0.12;
      bodyPivot.position.y = bodyHeight + Math.sin(elapsed * 44) * 0.035;
      bodyPivot.rotation.x = torsoLean;
      headPivot.rotation.set(
        Math.sin(elapsed * 52) * 0.08,
        Math.sin(elapsed * 58) * 0.12,
        Math.cos(elapsed * 41) * 0.16
      );
      left.armPivot.rotation.set(-1.58 + Math.sin(elapsed * 38) * 0.14, 0.25, 0.2);
      right.armPivot.rotation.set(-1.62 + Math.cos(elapsed * 38) * 0.14, -0.25, -0.2);
      left.clawGroup.position.y = -0.44 - clawExtend * 0.34;
      right.clawGroup.position.y = -0.44 - clawExtend * 0.34;
      auraLight.color.setHex(0xff3e18);
      auraLight.intensity = 8.5 + Math.sin(elapsed * 48) * 3.0;
      return;
    }

    let targetClaw = 0;
    let targetBodyY = 0;
    let targetLean = 0.04;
    let targetArmL = -0.16;
    let targetArmR = -0.16;
    let targetHeadPitch = 0.02;
    let targetHeadYaw = Math.sin(elapsed * 0.85) * 0.18;
    let targetHeadRoll = Math.sin(elapsed * 0.55) * 0.08;
    let targetAura = 1.4;
    let targetAuraColor = 0x9e3c16;

    if (state === 'sleep') {
      targetClaw = 0.0; // claws completely hidden in wide sleeves while asleep!
      targetBodyY = -0.68; // deeply curled/seated low on the shirdak pallet beside the hearth
      targetLean = 0.48;
      targetArmL = -0.62;
      targetArmR = -0.58;
      targetHeadPitch = 0.56 + Math.sin(elapsed * 0.95) * 0.06;
      targetHeadYaw = Math.sin(elapsed * 0.42) * 0.05;
      targetHeadRoll = 0.28;
      targetAura = 0.95;
      targetAuraColor = 0xc97432;
      shardGlow.intensity = 2.0 + Math.sin(elapsed * 3.1) * 0.7;
    } else if (state === 'patrol') {
      targetClaw = 0.08; // mostly concealed in sleeves
      targetBodyY = Math.sin(elapsed * 3.2) * 0.025;
      targetLean = 0.08;
      targetArmL = -0.22 + Math.sin(elapsed * 3.2) * 0.1;
      targetArmR = -0.22 - Math.sin(elapsed * 3.2) * 0.1;
      targetAura = 1.3;
    } else if (state === 'investigate') {
      targetClaw = 0.58; // claws sliding menacingly out!
      targetBodyY = Math.sin(elapsed * 4.2) * 0.03;
      targetLean = 0.16;
      targetArmL = -0.68 + Math.sin(elapsed * 2.5) * 0.1;
      targetArmR = -0.78 + Math.cos(elapsed * 2.5) * 0.1;
      targetHeadYaw = Math.sin(elapsed * 1.9) * 0.38;
      targetHeadRoll = Math.sin(elapsed * 1.2) * 0.18;
      targetAura = 2.4;
    } else if (state === 'chase') {
      targetClaw = 1.0; // full gleaming copper talons stretched forward!
      targetBodyY = Math.sin(elapsed * 9.0) * 0.055;
      targetLean = 0.3;
      targetArmL = -1.35 + Math.sin(elapsed * 9.0) * 0.16;
      targetArmR = -1.4 + Math.cos(elapsed * 9.0) * 0.16;
      targetHeadPitch = -0.18 + Math.sin(elapsed * 18) * 0.05;
      targetHeadYaw = Math.sin(elapsed * 14) * 0.08;
      targetHeadRoll = Math.sin(elapsed * 12) * 0.12;
      targetAura = 3.8;
      targetAuraColor = 0xc93114;
    } else if (state === 'peek') {
      targetClaw = 0.85;
      targetBodyY = -0.08 + Math.sin(elapsed * 2.8) * 0.02;
      targetLean = 0.42;
      targetArmL = -1.15 + Math.sin(elapsed * 4.2) * 0.12;
      targetArmR = -1.18 + Math.cos(elapsed * 3.8) * 0.14;
      targetHeadPitch = 0.08;
      targetHeadYaw = Math.sin(elapsed * 2.6) * 0.28;
      targetHeadRoll = 0.26;
      targetAura = 3.0;
      targetAuraColor = 0xc94218;
    }

    clawExtend = THREE.MathUtils.damp(clawExtend, targetClaw, 7.5, safeDt);
    bodyHeight = THREE.MathUtils.damp(bodyHeight, targetBodyY, 6.0, safeDt);
    torsoLean = THREE.MathUtils.damp(torsoLean, targetLean, 6.5, safeDt);
    armRaiseL = THREE.MathUtils.damp(armRaiseL, targetArmL, 7.5, safeDt);
    armRaiseR = THREE.MathUtils.damp(armRaiseR, targetArmR, 7.5, safeDt);

    bodyPivot.position.y = bodyHeight + (state === 'sleep' ? Math.sin(elapsed * 0.95) * 0.038 : 0);
    if (state !== 'sleep') {
      shardGlow.intensity = 1.4;
    }
    bodyPivot.rotation.x = torsoLean;
    headPivot.rotation.set(
      THREE.MathUtils.damp(headPivot.rotation.x, targetHeadPitch, 7, safeDt),
      THREE.MathUtils.damp(headPivot.rotation.y, targetHeadYaw, 7, safeDt),
      THREE.MathUtils.damp(headPivot.rotation.z, targetHeadRoll, 7, safeDt)
    );
    left.armPivot.rotation.set(armRaiseL, 0, state === 'chase' ? 0.16 : 0.08);
    right.armPivot.rotation.set(armRaiseR, 0, state === 'chase' ? -0.16 : -0.08);
    left.clawGroup.position.y = -0.44 - clawExtend * 0.34;
    right.clawGroup.position.y = -0.44 - clawExtend * 0.34;

    auraLight.color.setHex(targetAuraColor);
    auraLight.intensity = THREE.MathUtils.damp(auraLight.intensity, targetAura, 5, safeDt);
  };

  return {
    root,
    bodyPivot,
    headPivot,
    leftArmPivot: left.armPivot,
    rightArmPivot: right.armPivot,
    leftClawGroup: left.clawGroup,
    rightClawGroup: right.clawGroup,
    beltShard,
    auraLight,
    setBeltShardVisible: (visible: boolean) => {
      beltShard.visible = visible;
    },
    updateAnimation,
    dispose: () => {
      extraTex.forEach((t) => t.dispose());
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
