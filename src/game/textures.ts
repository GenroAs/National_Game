import * as THREE from 'three';

const BURANA_BRICK_URL = '/src/assets/images/burana_brick_tile_1798536615589.jpg';
const STEPPE_EARTH_URL = '/src/assets/images/steppe_earth_tile_1798536616348.jpg';

export interface BuranaTexturePack {
  brickAlbedo: THREE.Texture;
  brickBump: THREE.CanvasTexture;
  groundAlbedo: THREE.Texture;
  groundBump: THREE.CanvasTexture;
  stoneAlbedo: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  shyrdakAlbedo: THREE.CanvasTexture;
  yurtFeltAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  loadBrickRepeat: (repeatX: number, repeatY: number) => THREE.Texture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function pseudoNoise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function buildBrickBumpTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#3c3c3c';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const isBand = r === 4 || r === 5 || r === 11 || r === 12;
    const y = r * rowH;
    if (isBand) {
      // Karakhanid diagonal chevron relief
      ctx.strokeStyle = '#d4d4d4';
      ctx.lineWidth = 7;
      for (let x = -32; x < 544; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, y + rowH - 4);
        ctx.lineTo(x + 24, y + 4);
        ctx.lineTo(x + 48, y + rowH - 4);
        ctx.stroke();
      }
      continue;
    }
    const cols = 8;
    const colW = 512 / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const v = Math.floor(175 + pseudoNoise(c, r, 11) * 55);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function buildGroundBumpTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#686868';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const x = pseudoNoise(i, 1, 3) * 256;
    const y = pseudoNoise(i, 2, 7) * 256;
    const r = 1 + pseudoNoise(i, 3, 13) * 5.5;
    const shade = Math.floor(85 + pseudoNoise(i, 4, 21) * 140);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.45)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function buildStoneTextures(): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const [cA, ctxA] = makeCanvas(256, 256);
  const [cB, ctxB] = makeCanvas(256, 256);
  ctxA.fillStyle = '#73706a';
  ctxA.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = '#7a7a7a';
  ctxB.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 900; i++) {
    const x = pseudoNoise(i, 5, 2) * 256;
    const y = pseudoNoise(i, 6, 9) * 256;
    const r = 2 + pseudoNoise(i, 7, 17) * 10;
    const d = Math.floor(pseudoNoise(i, 8, 25) * 40 - 20);
    ctxA.fillStyle = `rgba(${118 + d},${114 + d},${106 + d},0.26)`;
    ctxA.beginPath();
    ctxA.arc(x, y, r, 0, Math.PI * 2);
    ctxA.fill();

    const bv = Math.floor(128 + d * 2.5);
    ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    ctxB.beginPath();
    ctxB.arc(x, y, r * 0.85, 0, Math.PI * 2);
    ctxB.fill();
  }

  // Subtle pale lichen patches for ancient balbals
  for (let i = 0; i < 40; i++) {
    const x = pseudoNoise(i, 9, 41) * 256;
    const y = pseudoNoise(i, 10, 43) * 256;
    const r = 4 + pseudoNoise(i, 11, 47) * 14;
    ctxA.fillStyle = 'rgba(130, 140, 112, 0.18)';
    ctxA.beginPath();
    ctxA.arc(x, y, r, 0, Math.PI * 2);
    ctxA.fill();
  }

  const albedo = new THREE.CanvasTexture(cA);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;

  const bump = new THREE.CanvasTexture(cB);
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  return { albedo, bump };
}

function buildWoodTextures(): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const [cA, ctxA] = makeCanvas(256, 512);
  const [cB, ctxB] = makeCanvas(256, 512);
  ctxA.fillStyle = '#473021';
  ctxA.fillRect(0, 0, 256, 512);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, 256, 512);

  // Vertical planks & grain
  for (let p = 0; p < 4; p++) {
    const px = p * 64;
    const shade = Math.floor(pseudoNoise(p, 1, 5) * 18 - 9);
    ctxA.fillStyle = `rgb(${71 + shade},${48 + Math.floor(shade * 0.7)},${33 + Math.floor(shade * 0.5)})`;
    ctxA.fillRect(px + 2, 0, 60, 512);

    ctxA.fillStyle = '#24170f';
    ctxA.fillRect(px, 0, 3, 512);
    ctxB.fillStyle = '#222222';
    ctxB.fillRect(px, 0, 4, 512);

    for (let g = 0; g < 60; g++) {
      const gx = px + 4 + pseudoNoise(g, p, 12) * 56;
      const alpha = 0.08 + pseudoNoise(g, p, 19) * 0.14;
      ctxA.strokeStyle = g % 2 === 0 ? `rgba(28,16,9,${alpha})` : `rgba(110,76,48,${alpha})`;
      ctxA.lineWidth = 1.4;
      ctxA.beginPath();
      ctxA.moveTo(gx, 0);
      ctxA.bezierCurveTo(gx + 5, 170, gx - 5, 340, gx + 2, 512);
      ctxA.stroke();

      ctxB.strokeStyle = g % 2 === 0 ? 'rgba(40,40,40,0.35)' : 'rgba(195,195,195,0.28)';
      ctxB.beginPath();
      ctxB.moveTo(gx, 0);
      ctxB.lineTo(gx, 512);
      ctxB.stroke();
    }
  }

  // Subtle Kyrgyz carved diamond trim along top/bottom rail
  ctxA.strokeStyle = '#6f4c30';
  ctxA.lineWidth = 3;
  ctxB.strokeStyle = '#d8d8d8';
  ctxB.lineWidth = 4;
  for (const bandY of [48, 464]) {
    for (let x = 16; x < 248; x += 32) {
      ctxA.beginPath();
      ctxA.moveTo(x, bandY - 12);
      ctxA.lineTo(x + 12, bandY);
      ctxA.lineTo(x, bandY + 12);
      ctxA.lineTo(x - 12, bandY);
      ctxA.closePath();
      ctxA.stroke();

      ctxB.beginPath();
      ctxB.moveTo(x, bandY - 12);
      ctxB.lineTo(x + 12, bandY);
      ctxB.lineTo(x, bandY + 12);
      ctxB.lineTo(x - 12, bandY);
      ctxB.closePath();
      ctxB.stroke();
    }
  }

  const albedo = new THREE.CanvasTexture(cA);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;

  const bump = new THREE.CanvasTexture(cB);
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  return { albedo, bump };
}

function buildShyrdakTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  // Deep crimson/terracotta Kyrgyz felt base
  ctx.fillStyle = '#4e1f1c';
  ctx.fillRect(0, 0, 512, 256);

  // Cream felt border with tooth-motif
  ctx.strokeStyle = '#c8b490';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 488, 232);

  // Dark indigo inner frame
  ctx.strokeStyle = '#1e2430';
  ctx.lineWidth = 5;
  ctx.strokeRect(24, 24, 464, 208);

  // Stylized kochkor muyuz (ram's horn) diamonds
  for (let i = 0; i < 3; i++) {
    const cx = 104 + i * 152;
    const cy = 128;
    ctx.strokeStyle = '#d19b4d';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 52);
    ctx.lineTo(cx + 52, cy);
    ctx.lineTo(cx, cy + 52);
    ctx.lineTo(cx - 52, cy);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#cbb896';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 28);
    ctx.lineTo(cx + 28, cy);
    ctx.lineTo(cx, cy + 28);
    ctx.lineTo(cx - 28, cy);
    ctx.closePath();
    ctx.stroke();

    // Small horn curls
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + sx * 34, cy + sy * 34, 10, 0, Math.PI * 1.4);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildYurtFeltTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#c4baa4';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const x = pseudoNoise(i, 3, 15) * 256;
    const y = pseudoNoise(i, 4, 29) * 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90,78,60,0.08)' : 'rgba(240,234,220,0.1)';
    ctx.fillRect(x, y, 8, 2);
  }
  // Traditional red frieze band near top
  ctx.fillStyle = '#732922';
  ctx.fillRect(0, 38, 256, 24);
  ctx.strokeStyle = '#d4a359';
  ctx.lineWidth = 3;
  for (let x = 0; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x + 4, 58);
    ctx.lineTo(x + 16, 42);
    ctx.lineTo(x + 28, 58);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function buildRadialTexture(inner: string, mid: string, outer: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.55, mid);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuranaTextures(renderer: THREE.WebGLRenderer): BuranaTexturePack {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const loader = new THREE.TextureLoader();

  const brickAlbedo = loader.load(BURANA_BRICK_URL);
  brickAlbedo.colorSpace = THREE.SRGBColorSpace;
  brickAlbedo.wrapS = THREE.RepeatWrapping;
  brickAlbedo.wrapT = THREE.RepeatWrapping;
  brickAlbedo.repeat.set(3, 4);
  brickAlbedo.anisotropy = maxAniso;

  const brickBump = buildBrickBumpTexture();
  brickBump.repeat.set(3, 4);
  brickBump.anisotropy = maxAniso;

  const groundAlbedo = loader.load(STEPPE_EARTH_URL);
  groundAlbedo.colorSpace = THREE.SRGBColorSpace;
  groundAlbedo.wrapS = THREE.RepeatWrapping;
  groundAlbedo.wrapT = THREE.RepeatWrapping;
  groundAlbedo.repeat.set(22, 22);
  groundAlbedo.anisotropy = maxAniso;

  const groundBump = buildGroundBumpTexture();
  groundBump.repeat.set(22, 22);

  const stone = buildStoneTextures();
  stone.albedo.anisotropy = maxAniso;
  const wood = buildWoodTextures();
  wood.albedo.anisotropy = maxAniso;
  const shyrdakAlbedo = buildShyrdakTexture();
  shyrdakAlbedo.anisotropy = maxAniso;
  const yurtFeltAlbedo = buildYurtFeltTexture();
  const contactShadow = buildRadialTexture(
    'rgba(0,0,0,0.62)',
    'rgba(0,0,0,0.28)',
    'rgba(0,0,0,0)'
  );
  const glowSprite = buildRadialTexture(
    'rgba(255,230,175,1)',
    'rgba(218,150,70,0.38)',
    'rgba(218,150,70,0)'
  );

  const loadBrickRepeat = (repeatX: number, repeatY: number): THREE.Texture => {
    const tex = loader.load(BURANA_BRICK_URL);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    return tex;
  };

  return {
    brickAlbedo,
    brickBump,
    groundAlbedo,
    groundBump,
    stoneAlbedo: stone.albedo,
    stoneBump: stone.bump,
    woodAlbedo: wood.albedo,
    woodBump: wood.bump,
    shyrdakAlbedo,
    yurtFeltAlbedo,
    contactShadow,
    glowSprite,
    loadBrickRepeat,
    dispose: () => {
      brickAlbedo.dispose();
      brickBump.dispose();
      groundAlbedo.dispose();
      groundBump.dispose();
      stone.albedo.dispose();
      stone.bump.dispose();
      wood.albedo.dispose();
      wood.bump.dispose();
      shyrdakAlbedo.dispose();
      yurtFeltAlbedo.dispose();
      contactShadow.dispose();
      glowSprite.dispose();
    },
  };
}
