import * as THREE from 'three';
import {
  BATTERY_PICKUP_US,
  EXIT_OUTER_R,
  EXIT_U_THRESHOLD,
  MAX_U,
  NICHES,
  NICHE_LOW_HEIGHT,
  NICHE_OUTER_R,
  NICHE_TALL_HEIGHT,
  NICHE_U_HALF,
  R_INNER,
  R_OUTER,
  ROTTEN_STEP_US,
  ROTTEN_U_HALF,
  SLIT_WINDOWS,
  TIERS,
  TIER_HEIGHT,
  TOTAL_HEIGHT,
  TOTAL_STEPS,
  floorHeightAtU,
  isLowNicheIndex,
} from './spiralMath';
import { BuranaTexturePack } from './textures';

export interface BatteryPickupVisual {
  u: number;
  mesh: THREE.Group;
  collected: boolean;
}

export interface SpiralTowerWorld {
  group: THREE.Group;
  exitAnchor: THREE.Object3D;
  upperSlitAnchor: THREE.Object3D;
  batteryPickups: BatteryPickupVisual[];
  update: (dt: number, elapsed: number, playerU: number) => void;
  dispose: () => void;
}

export function buildSpiralTower(textures: BuranaTexturePack): SpiralTowerWorld {
  const group = new THREE.Group();
  group.name = 'burana_spiral_tower_18';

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

  // Dedicated TextureLoader repeats (never clone() unloaded textures!)
  const brickTex = textures.loadBrickRepeat(6, 26);
  const brickBump = textures.brickBump.clone();
  brickBump.needsUpdate = true;
  brickBump.repeat.set(6, 26);

  const brickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: brickTex,
      bumpMap: brickBump,
      bumpScale: 0.11,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );

  // Outer wall panels use smaller per-panel repeat so brickwork reads crisp & tactile
  const panelBrickTex = textures.loadBrickRepeat(1.4, 2.2);
  const panelBrickBump = textures.brickBump.clone();
  panelBrickBump.needsUpdate = true;
  panelBrickBump.repeat.set(1.4, 2.2);
  const panelBrickMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2c6cf,
      map: panelBrickTex,
      bumpMap: panelBrickBump,
      bumpScale: 0.1,
      roughness: 0.93,
      metalness: 0.02,
    })
  );

  const innerColumnBrickTex = textures.loadBrickRepeat(2.5, 28);
  const innerColumnMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb5bac4,
      map: innerColumnBrickTex,
      bumpMap: brickBump,
      bumpScale: 0.09,
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb7afa3,
      map: textures.stoneAlbedo,
      bumpMap: textures.stoneBump,
      bumpScale: 0.08,
      roughness: 0.89,
      metalness: 0.03,
    })
  );

  const rottenWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7a4f33,
      map: textures.woodAlbedo,
      bumpMap: textures.woodBump,
      bumpScale: 0.1,
      roughness: 0.88,
      metalness: 0.04,
    })
  );

  const nicheFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3e2b,
      map: textures.woodAlbedo,
      roughness: 0.84,
      metalness: 0.05,
    })
  );

  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c3036,
      roughness: 0.55,
      metalness: 0.82,
    })
  );

  const colHeight = TOTAL_HEIGHT + 5.2;

  // 1. Massive 18-floor central brick newel column
  const newel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(R_INNER, R_INNER + 0.04, colHeight, 24)),
    innerColumnMat
  );
  newel.position.y = colHeight / 2 - 0.5;
  newel.receiveShadow = true;
  group.add(newel);

  // Iron floor band markers around central column (InstancedMesh for 18 tiers)
  const bandGeo = trackGeo(new THREE.CylinderGeometry(R_INNER + 0.035, R_INNER + 0.035, 0.22, 24));
  const bandInst = new THREE.InstancedMesh(bandGeo, ironMat, TIERS);
  const dummy = new THREE.Object3D();
  for (let tier = 1; tier <= TIERS; tier++) {
    dummy.position.set(0, tier * TIER_HEIGHT, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bandInst.setMatrixAt(tier - 1, dummy.matrix);
  }
  bandInst.instanceMatrix.needsUpdate = true;
  group.add(bandInst);

  // 2. Outer cylindrical tower wall built with InstancedMesh (fast across 18 tiers!)
  const segCount = 32;
  const dAngle = (Math.PI * 2) / segCount;
  const ringHeight = TIER_HEIGHT;
  const ringCount = TIERS + 1;
  const segW = 2 * R_OUTER * Math.sin(dAngle / 2) + 0.14;

  const isWallOpening = (angle: number, yMid: number): boolean => {
    const normA = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    // Bottom exit archway
    if (yMid < 3.4 && (normA < 0.38 || normA > Math.PI * 2 - 0.38)) {
      return true;
    }
    // Check all hiding crevices with generous clearance so no brick panel ever blocks entry!
    for (let i = 0; i < NICHES.length; i++) {
      const nu = NICHES[i];
      const nAngle = ((nu % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const nY = floorHeightAtU(nu);
      if (
        Math.abs(yMid - (nY + 1.25)) < 2.6 &&
        Math.abs(Math.atan2(Math.sin(normA - nAngle), Math.cos(normA - nAngle))) < NICHE_U_HALF + 0.08
      ) {
        return true;
      }
    }
    return false;
  };

  const wallTransforms: THREE.Matrix4[] = [];
  for (let ri = 0; ri < ringCount; ri++) {
    const yMid = ri * ringHeight + ringHeight / 2 - 0.5;
    for (let si = 0; si < segCount; si++) {
      const aMid = si * dAngle + dAngle / 2;
      if (isWallOpening(aMid, yMid)) continue;
      dummy.position.set(Math.cos(aMid) * (R_OUTER + 0.2), yMid, Math.sin(aMid) * (R_OUTER + 0.2));
      dummy.rotation.set(0, -aMid, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wallTransforms.push(dummy.matrix.clone());
    }
  }

  const wallGeo = trackGeo(new THREE.BoxGeometry(0.46, ringHeight + 0.14, segW));
  const wallInst = new THREE.InstancedMesh(wallGeo, panelBrickMat, wallTransforms.length);
  for (let i = 0; i < wallTransforms.length; i++) {
    wallInst.setMatrixAt(i, wallTransforms[i]);
  }
  wallInst.instanceMatrix.needsUpdate = true;
  wallInst.receiveShadow = true;
  group.add(wallInst);

  // Subtle recessed dark outer backing placed OUTSIDE NICHE_OUTER_R so it never blocks hiding crevices!
  const sealGeo = trackGeo(new THREE.CylinderGeometry(NICHE_OUTER_R + 0.55, NICHE_OUTER_R + 0.55, colHeight, 24, 1, true));
  const sealMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x070d18,
      side: THREE.BackSide,
    })
  );
  const sealMesh = new THREE.Mesh(sealGeo, sealMat);
  sealMesh.position.y = colHeight / 2 - 0.5;
  group.add(sealMesh);

  // Build clearly framed narrow recessed hiding crevices (щели) — alternating tall & low crouch-required!
  const buildAlcove = (
    uCenter: number,
    outerR: number,
    halfAngle: number,
    height: number,
    openBack: boolean,
    withWoodFrame: boolean,
    isLow = false
  ) => {
    const baseY = floorHeightAtU(uCenter);
    const width = 2 * R_OUTER * Math.sin(halfAngle) + 0.44;
    const depth = outerR - R_OUTER + 0.45;
    const alcove = new THREE.Group();
    alcove.position.set(Math.cos(uCenter) * R_OUTER, baseY, Math.sin(uCenter) * R_OUTER);
    alcove.rotation.y = -uCenter;

    // Floor slab extending back inside niche
    const fl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(depth + 0.35, 0.36, width)), stoneMat);
    fl.position.set(depth / 2 - 0.15, -0.18, 0);
    fl.receiveShadow = true;
    alcove.add(fl);

    // Ceiling slab
    const cl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(depth + 0.25, 0.34, width)), panelBrickMat);
    cl.position.set(depth / 2 - 0.1, height + 0.17, 0);
    alcove.add(cl);

    // Side walls
    for (const sz of [-1, 1]) {
      const sw = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(depth + 0.2, height + 0.35, 0.35)), panelBrickMat);
      sw.position.set(depth / 2 - 0.1, height / 2, sz * (width / 2 - 0.17));
      sw.receiveShadow = true;
      alcove.add(sw);
    }

    if (!openBack) {
      const bw = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.35, height + 0.35, width)), panelBrickMat);
      bw.position.set(depth - 0.08, height / 2, 0);
      bw.receiveShadow = true;
      alcove.add(bw);
    }

    // Distinct weathered wooden arch frame + exact single-floor masonry header (NEVER bleeds into floor above!)
    if (withWoodFrame) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, height, 0.16)), nicheFrameMat);
        post.position.set(0.0, height / 2, sz * (width / 2 - 0.24));
        alcove.add(post);
      }
      const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.22, width - 0.32)), nicheFrameMat);
      lintel.position.set(0.0, height - 0.04, 0);
      alcove.add(lintel);

      const headerH = Math.max(0.4, TIER_HEIGHT - height - 0.08);
      const header = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, headerH, width + 0.5)), panelBrickMat);
      header.position.set(0.22, height + headerH / 2 + 0.04, 0);
      alcove.add(header);

      const markMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: isLow ? 0xd99b52 : 0x6ea0d4,
          transparent: true,
          opacity: isLow ? 0.72 : 0.62,
        })
      );
      const mark = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.32, Math.max(0.65, width - 0.75))), markMat);
      mark.rotation.x = -Math.PI / 2;
      mark.position.set(0.42, 0.03, 0);
      alcove.add(mark);
    }

    group.add(alcove);
  };

  for (let i = 0; i < NICHES.length; i++) {
    const isLow = isLowNicheIndex(i);
    buildAlcove(
      NICHES[i],
      NICHE_OUTER_R + 0.15,
      NICHE_U_HALF + 0.04,
      isLow ? NICHE_LOW_HEIGHT : NICHE_TALL_HEIGHT,
      false,
      true,
      isLow
    );
  }

  // Bottom Exit Archway & glowing cool moonlight doorway
  buildAlcove(0, EXIT_OUTER_R + 0.55, EXIT_U_THRESHOLD + 0.08, 3.2, true, false);

  const baseFloor = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(EXIT_OUTER_R + 5, 32)), stoneMat);
  baseFloor.rotation.x = -Math.PI / 2;
  baseFloor.position.y = -0.02;
  baseFloor.receiveShadow = true;
  group.add(baseFloor);

  // Dark domed ceiling cap above top floor (with small starlight oculus glint)
  const roof = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(R_OUTER + 0.8, 32)), innerColumnMat);
  roof.rotation.x = Math.PI / 2;
  roof.position.y = TOTAL_HEIGHT + 4.1;
  group.add(roof);

  // Sealed masonry wall behind spawn point (top landing)
  const topBlock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(R_OUTER - R_INNER + 0.5, 3.6, 0.36)), brickMat);
  topBlock.position.set((R_INNER + R_OUTER) / 2, TOTAL_HEIGHT + 1.7, 0.72);
  group.add(topBlock);

  // 3. 432 Spiral Stone Steps (+ rotten timber plank sections) via InstancedMesh!
  const stepArc = MAX_U / TOTAL_STEPS;
  const stepRise = TIER_HEIGHT / (TOTAL_STEPS / TIERS);
  const treadW = R_OUTER - R_INNER + 0.18;
  const midR = (R_INNER + R_OUTER) / 2;
  const arcLen = Math.max(0.45, R_OUTER * stepArc * 1.18);

  const stoneStepMatrices: THREE.Matrix4[] = [];
  const rottenPlankMatrices: THREE.Matrix4[] = [];

  for (let i = 0; i <= TOTAL_STEPS; i++) {
    const u = i * stepArc;
    const y = floorHeightAtU(u);
    const isRotten = ROTTEN_STEP_US.some((ru) => Math.abs(u - ru) <= ROTTEN_U_HALF);

    if (isRotten) {
      for (let p = -1; p <= 1; p++) {
        const localZ = p * (arcLen * 0.32);
        const localX = p === 0 ? 0.06 : -0.04;
        const cosU = Math.cos(u);
        const sinU = Math.sin(u);
        const worldX = Math.cos(u) * midR + localX * cosU - localZ * sinU;
        const worldZ = Math.sin(u) * midR + localX * sinU + localZ * cosU;
        dummy.position.set(worldX, y - stepRise * 0.24, worldZ);
        dummy.rotation.set(0, -u, p * 0.025);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rottenPlankMatrices.push(dummy.matrix.clone());
      }
    } else {
      dummy.position.set(Math.cos(u) * midR, y - stepRise * 0.56, Math.sin(u) * midR);
      dummy.rotation.set(0, -u, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stoneStepMatrices.push(dummy.matrix.clone());
    }
  }

  const stoneStepGeo = trackGeo(new THREE.BoxGeometry(treadW, stepRise * 1.14, arcLen));
  const stoneStepInst = new THREE.InstancedMesh(stoneStepGeo, stoneMat, stoneStepMatrices.length);
  for (let i = 0; i < stoneStepMatrices.length; i++) {
    stoneStepInst.setMatrixAt(i, stoneStepMatrices[i]);
  }
  stoneStepInst.instanceMatrix.needsUpdate = true;
  stoneStepInst.receiveShadow = true;
  group.add(stoneStepInst);

  const plankGeo = trackGeo(new THREE.BoxGeometry(treadW - 0.16, stepRise * 0.48, arcLen * 0.25));
  const plankInst = new THREE.InstancedMesh(plankGeo, rottenWoodMat, rottenPlankMatrices.length);
  for (let i = 0; i < rottenPlankMatrices.length; i++) {
    plankInst.setMatrixAt(i, rottenPlankMatrices[i]);
  }
  plankInst.instanceMatrix.needsUpdate = true;
  plankInst.receiveShadow = true;
  group.add(plankInst);

  // 4. 36 Moonlight Arrow-Slit Windows (2 per floor!) with glowing silver-blue sky panes & soft shafts!
  const slitGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x6f98cf,
    })
  );
  const slitFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262424,
      roughness: 0.94,
      metalness: 0.05,
    })
  );
  const moonBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x6f98cf,
      transparent: true,
      opacity: 0.024,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const moonBeamGeo = trackGeo(new THREE.ConeGeometry(0.95, 3.6, 12, 1, true));

  const slitPositionsXYZ: THREE.Vector3[] = [];
  for (const su of SLIT_WINDOWS) {
    const sy = floorHeightAtU(su) + 1.9;
    const sx = Math.cos(su) * (R_OUTER - 0.03);
    const sz = Math.sin(su) * (R_OUTER - 0.03);

    const slitGroup = new THREE.Group();
    slitGroup.position.set(sx, sy, sz);
    slitGroup.rotation.y = -su;

    // Bright pale night-sky window opening clearly visible against dark brick!
    const slitPane = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 1.05, 0.24)), slitGlowMat);
    slitPane.position.x = -0.01;
    slitGroup.add(slitPane);

    // Stone jambs, sill, and lintel
    for (const zSign of [-1, 1]) {
      const jamb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 1.24, 0.09)), slitFrameMat);
      jamb.position.set(-0.04, 0, zSign * 0.16);
      slitGroup.add(jamb);
    }
    const sill = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.1, 0.42)), slitFrameMat);
    sill.position.set(-0.05, -0.57, 0);
    slitGroup.add(sill);
    const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.1, 0.42)), slitFrameMat);
    lintel.position.set(-0.05, 0.57, 0);
    slitGroup.add(lintel);

    // Angled soft volumetric moonlight cone spilling inward onto the stone steps
    const beam = new THREE.Mesh(moonBeamGeo, moonBeamMat);
    beam.position.set(-1.35, -0.68, 0);
    beam.rotation.z = -1.1;
    slitGroup.add(beam);

    group.add(slitGroup);

    // Record interior spill anchor for our pooled dynamic window PointLights
    slitPositionsXYZ.push(new THREE.Vector3(Math.cos(su) * (R_OUTER - 0.72), sy - 0.15, Math.sin(su) * (R_OUTER - 0.72)));
  }

  // Pooled dynamic moonlight PointLights (subtle cool spill near arrow slits — keeps flashlight-off genuinely dark!)
  const windowLights: THREE.PointLight[] = [];
  for (let i = 0; i < 4; i++) {
    const wl = new THREE.PointLight(0x5d84bd, 1.1, 7.0, 1.65);
    group.add(wl);
    windowLights.push(wl);
  }

  // 5. Spare Battery Pickups glowing faintly on stone steps
  const batteryPickups: BatteryPickupVisual[] = [];
  const batBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd49b4a,
      emissive: 0x6e4714,
      emissiveIntensity: 0.7,
      roughness: 0.35,
      metalness: 0.75,
    })
  );
  const batCapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22252a,
      roughness: 0.4,
      metalness: 0.85,
    })
  );
  for (const bu of BATTERY_PICKUP_US) {
    const bGroup = new THREE.Group();
    const by = floorHeightAtU(bu);
    bGroup.position.set(Math.cos(bu) * 2.25, by + 0.18, Math.sin(bu) * 2.25);

    const cyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.24, 10)), batBodyMat);
    cyl.rotation.z = Math.PI / 2;
    bGroup.add(cyl);
    const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 8)), batCapMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = 0.13;
    bGroup.add(cap);
    const halo = new THREE.Sprite(
      trackMat(
        new THREE.SpriteMaterial({
          map: textures.glowSprite,
          color: 0xf4c87a,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    halo.scale.set(0.75, 0.75, 1);
    bGroup.add(halo);

    group.add(bGroup);
    batteryPickups.push({ u: bu, mesh: bGroup, collected: false });
  }

  // 6. Exit Moonlit Glow Beacon at the bottom archway
  const exitPortalMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x628bc4,
      transparent: true,
      opacity: 0.85,
    })
  );
  const exitBackdrop = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.4, 3.8)), exitPortalMat);
  exitBackdrop.position.set(EXIT_OUTER_R + 0.35, 1.55, 0);
  exitBackdrop.rotation.y = -Math.PI / 2;
  group.add(exitBackdrop);

  const exitLight = new THREE.PointLight(0x88b4f0, 12, 16, 1.5);
  exitLight.position.set(EXIT_OUTER_R - 1.1, 2.0, 0);
  group.add(exitLight);

  // PositionalAudio anchors
  const exitAnchor = new THREE.Object3D();
  exitAnchor.position.set(EXIT_OUTER_R - 0.3, 1.45, 0);
  group.add(exitAnchor);

  const upperSlitAnchor = new THREE.Object3D();
  const topSlitU = SLIT_WINDOWS[SLIT_WINDOWS.length - 1];
  upperSlitAnchor.position.set(
    Math.cos(topSlitU) * R_OUTER,
    floorHeightAtU(topSlitU) + 1.8,
    Math.sin(topSlitU) * R_OUTER
  );
  group.add(upperSlitAnchor);

  const update = (dt: number, elapsed: number, playerU: number) => {
    void dt;
    exitLight.intensity = 11.5 + Math.sin(elapsed * 0.9) * 0.9;

    // Assign our 4 pooled moonlight PointLights to the 4 closest arrow slits around playerU!
    const indexed = SLIT_WINDOWS.map((su, idx) => ({
      idx,
      dist: Math.abs(su - playerU),
    }));
    indexed.sort((a, b) => a.dist - b.dist);
    for (let i = 0; i < windowLights.length; i++) {
      const targetIdx = indexed[i]?.idx;
      if (targetIdx !== undefined) {
        windowLights[i].position.copy(slitPositionsXYZ[targetIdx]);
        windowLights[i].intensity = (i < 2 ? 0.9 : 0.5) + Math.sin(elapsed * 0.6 + i) * 0.08;
      }
    }

    // Subtle floating bob on uncollected spare batteries
    for (let i = 0; i < batteryPickups.length; i++) {
      const bp = batteryPickups[i];
      if (!bp.collected) {
        bp.mesh.visible = true;
        bp.mesh.position.y = floorHeightAtU(bp.u) + 0.22 + Math.sin(elapsed * 2.2 + i) * 0.05;
        bp.mesh.rotation.y = elapsed * 1.1 + i;
      } else {
        bp.mesh.visible = false;
      }
    }
  };

  return {
    group,
    exitAnchor,
    upperSlitAnchor,
    batteryPickups,
    update,
    dispose: () => {
      brickTex.dispose();
      brickBump.dispose();
      panelBrickTex.dispose();
      panelBrickBump.dispose();
      innerColumnBrickTex.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
