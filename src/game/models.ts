import * as THREE from 'three';
import {
  createBallCoreTexture,
  createContactShadowTexture,
  createCourtRoughnessTexture,
  createCourtTexture,
  createGroundTexture,
  createSkyDomeTexture,
} from './textures';
import {
  ARENA,
  ArenaId,
  BallSkinId,
  POWERUP_META,
  PowerUpType,
  SHOP_ARENAS,
  SHOP_BALLS,
  SHOP_SKINS,
  StrikerSkinId,
} from './types';

export interface StrikerVisual {
  root: THREE.Group;
  body: THREE.Group;
  athlete: THREE.Group;
  arms: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshStandardMaterial;
  bumperMat: THREE.MeshStandardMaterial;
  thrusterMat: THREE.MeshBasicMaterial;
  iceCage: THREE.Group;
  fireHalo: THREE.Mesh;
  megaScaleRing: THREE.Mesh;
  shadow: THREE.Mesh;
}

export interface BallVisual {
  root: THREE.Group;
  core: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  shellMat: THREE.MeshPhysicalMaterial;
  ringA: THREE.Mesh;
  ringB: THREE.Mesh;
  light: THREE.PointLight;
  shadow: THREE.Mesh;
}

export interface StadiumVisual {
  root: THREE.Group;
  crowdBodies: THREE.InstancedMesh;
  crowdHeads: THREE.InstancedMesh;
  crowdBaseY: Float32Array;
  crowdPhase: Float32Array;
  p1GoalBars: THREE.MeshBasicMaterial;
  p2GoalBars: THREE.MeshBasicMaterial;
  cornerBumperMats: THREE.MeshStandardMaterial[];
  p1RailMat: THREE.MeshStandardMaterial;
  p2RailMat: THREE.MeshStandardMaterial;
  dustMotes: THREE.Points;
}

export interface PowerUpVisual {
  root: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
  beacon: THREE.Mesh;
  light: THREE.PointLight;
}

export function buildEnvironment(
  arenaId: ArenaId,
  maxAnisotropy: number,
): { root: THREE.Group; dispose: () => void } {
  const arena = SHOP_ARENAS.find((a) => a.id === arenaId) ?? SHOP_ARENAS[0];
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Sky Dome
  const skyGeo = new THREE.SphereGeometry(165, 32, 20);
  const skyTex = createSkyDomeTexture(arenaId);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.rotation.y = -Math.PI * 0.5;
  root.add(sky);
  disposables.push(skyGeo, skyTex, skyMat);

  // Sculpted Terrain Floor
  const groundGeo = new THREE.PlaneGeometry(260, 260, 48, 48);
  groundGeo.rotateX(-Math.PI / 2);
  const pos = groundGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dist = Math.hypot(x * 0.85, z * 0.55);
    const bowl = Math.max(0, Math.min(1, (dist - 19) / 28));
    const wave =
      arenaId === 'tokyo'
        ? 0
        : Math.sin(x * 0.085 + z * 0.04) * 2.1 +
          Math.cos(z * 0.065 - x * 0.05) * 1.6 +
          Math.sin((x + z) * 0.14) * 0.55;
    pos.setY(i, -2.6 + bowl * (wave + (arenaId === 'tokyo' ? 0 : dist * 0.065)));
  }
  groundGeo.computeVertexNormals();

  const groundTex = createGroundTexture(arenaId, maxAnisotropy);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: arenaId === 'arctic' ? 0.42 : arenaId === 'tokyo' ? 0.25 : 0.9,
    metalness: arenaId === 'tokyo' ? 0.65 : arenaId === 'arctic' ? 0.15 : 0.04,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  root.add(ground);
  disposables.push(groundGeo, groundTex, groundMat);

  // Distinct Horizon Landmarks per Arena
  if (arenaId === 'tokyo') {
    // Glowing Neon Skyscraper Skyline!
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    bGeo.translate(0, 0.5, 0);
    const bMat = new THREE.MeshStandardMaterial({
      color: 0x18192e,
      roughness: 0.35,
      metalness: 0.72,
    });
    const winMatCyan = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const winMatPink = new THREE.MeshBasicMaterial({ color: 0xec4899 });
    const count = 34;
    const buildings = new THREE.InstancedMesh(bGeo, bMat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
      const r = 38 + Math.random() * 44;
      const w = 4.2 + Math.random() * 6.5;
      const h = 14 + Math.random() * 34;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      dummy.position.set(px, -2.6, pz);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      buildings.setMatrixAt(i, dummy.matrix);

      // Vertical neon edge strip on closer towers
      if (i % 2 === 0) {
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, h * 0.82, 0.32),
          i % 4 === 0 ? winMatCyan : winMatPink,
        );
        strip.position.set(px * 0.94, h * 0.42, pz * 0.94);
        root.add(strip);
      }
    }
    buildings.instanceMatrix.needsUpdate = true;
    buildings.computeBoundingSphere();
    root.add(buildings);
    disposables.push(bGeo, bMat, winMatCyan, winMatPink);
  } else {
    // Desert monoliths, Arctic ice glaciers, or Magma basalt peaks
    const spireGeo =
      arenaId === 'arctic'
        ? new THREE.OctahedronGeometry(1, 0)
        : new THREE.ConeGeometry(1, 1, arenaId === 'magma' ? 6 : 7);
    if (arenaId !== 'arctic') spireGeo.translate(0, 0.5, 0);
    const spireMat = new THREE.MeshStandardMaterial({
      color: arena.spireHex,
      roughness: arenaId === 'arctic' ? 0.18 : 0.88,
      metalness: arenaId === 'arctic' ? 0.3 : 0.06,
      flatShading: true,
      emissive: arenaId === 'magma' ? 0x3b0c04 : 0x000000,
      emissiveIntensity: arenaId === 'magma' ? 0.4 : 0,
    });
    const spireCount = 28;
    const spires = new THREE.InstancedMesh(spireGeo, spireMat, spireCount);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < spireCount; i++) {
      const a = (i / spireCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const r = 42 + Math.random() * 48;
      const h = 9 + Math.random() * 22;
      const w = 3.2 + Math.random() * 6.8;
      dummy.position.set(Math.cos(a) * r, arenaId === 'arctic' ? h * 0.3 - 2 : -3.2, Math.sin(a) * r);
      dummy.rotation.set(0, Math.random() * Math.PI, (Math.random() - 0.5) * 0.14);
      dummy.scale.set(w, h, w * (0.75 + Math.random() * 0.45));
      dummy.updateMatrix();
      spires.setMatrixAt(i, dummy.matrix);
      if (arenaId === 'arctic') {
        color.setHSL(0.53 + Math.random() * 0.05, 0.65, 0.62 + Math.random() * 0.18);
      } else if (arenaId === 'magma') {
        color.setHSL(0.02, 0.25, 0.12 + Math.random() * 0.08);
      } else {
        color.setHSL(0.04 + Math.random() * 0.03, 0.34, 0.24 + Math.random() * 0.12);
      }
      spires.setColorAt(i, color);
    }
    spires.instanceMatrix.needsUpdate = true;
    if (spires.instanceColor) spires.instanceColor.needsUpdate = true;
    spires.computeBoundingSphere();
    root.add(spires);
    disposables.push(spireGeo, spireMat);

    // Magma glowing lava moat ring around volcano stadium
    if (arenaId === 'magma') {
      const lavaGeo = new THREE.RingGeometry(24, 34, 48);
      lavaGeo.rotateX(-Math.PI / 2);
      const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff4d00 });
      const lava = new THREE.Mesh(lavaGeo, lavaMat);
      lava.position.y = -2.2;
      root.add(lava);
      disposables.push(lavaGeo, lavaMat);
    }
  }

  return {
    root,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function buildStadium(
  arenaId: ArenaId,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): StadiumVisual {
  const arena = SHOP_ARENAS.find((a) => a.id === arenaId) ?? SHOP_ARENAS[0];
  const root = new THREE.Group();
  const hw = ARENA.HALF_W;
  const hl = ARENA.HALF_L;
  const ghw = ARENA.GOAL_HALF_W;

  // Sub-deck metallic plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(ARENA.WIDTH + 3.2, 2.8, ARENA.LENGTH + 5.2),
    new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.62, metalness: 0.72 }),
  );
  plinth.position.y = -1.48;
  plinth.receiveShadow = true;
  root.add(plinth);

  // Main pitch
  const courtTex = createCourtTexture(arenaId, maxAnisotropy);
  const roughTex = createCourtRoughnessTexture(maxAnisotropy);
  const court = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA.WIDTH, ARENA.LENGTH).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({
      map: courtTex,
      roughnessMap: roughTex,
      roughness: arenaId === 'arctic' ? 0.16 : 0.28,
      metalness: 0.22,
      clearcoat: isSoftwareGl ? 0 : 0.72,
      clearcoatRoughness: 0.16,
    }),
  );
  court.receiveShadow = true;
  root.add(court);

  // Perimeter rails & LED strips
  const railFrameMat = new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.35, metalness: 0.85 });
  const glassRailMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9f2ff,
    transparent: true,
    opacity: 0.2,
    roughness: 0.1,
    metalness: 0.1,
    depthWrite: false,
  });
  const p1RailMat = new THREE.MeshStandardMaterial({
    color: arena.p1Accent,
    emissive: arena.p1Accent,
    emissiveIntensity: 1.6,
    roughness: 0.3,
    metalness: 0.4,
  });
  const p2RailMat = new THREE.MeshStandardMaterial({
    color: arena.p2Accent,
    emissive: arena.p2Accent,
    emissiveIntensity: 1.6,
    roughness: 0.3,
    metalness: 0.4,
  });

  for (const side of [-1, 1]) {
    const xPos = side * (hw + 0.28);
    const len = ARENA.LENGTH - ARENA.CORNER_BEVEL * 2 + 0.6;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, len), railFrameMat);
    base.position.set(xPos, 0.22, 0);
    base.castShadow = !isSoftwareGl;
    base.receiveShadow = true;
    root.add(base);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, len - 0.6), glassRailMat);
    glass.position.set(xPos, 0.8, 0);
    glass.renderOrder = 2;
    root.add(glass);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, len - 0.3), railFrameMat);
    cap.position.set(xPos, 1.18, 0);
    root.add(cap);

    const stripLen = ARENA.HALF_L - ARENA.CORNER_BEVEL - 0.1;
    const stripGeo = new THREE.BoxGeometry(0.08, 0.11, stripLen);
    const p1Strip = new THREE.Mesh(stripGeo, p1RailMat);
    p1Strip.position.set(side * (hw + 0.01), 0.3, stripLen * 0.5 + 0.08);
    root.add(p1Strip);

    const p2Strip = new THREE.Mesh(stripGeo, p2RailMat);
    p2Strip.position.set(side * (hw + 0.01), 0.3, -stripLen * 0.5 - 0.08);
    root.add(p2Strip);
  }

  const endWallLen = hw - ghw - ARENA.CORNER_BEVEL * 0.4;
  for (const end of [-1, 1]) {
    const zPos = end * (hl + 0.28);
    const stripMat = end === 1 ? p1RailMat : p2RailMat;
    for (const side of [-1, 1]) {
      const centerX = side * (ghw + endWallLen * 0.5);
      const base = new THREE.Mesh(new THREE.BoxGeometry(endWallLen, 0.44, 0.56), railFrameMat);
      base.position.set(centerX, 0.22, zPos);
      base.castShadow = !isSoftwareGl;
      base.receiveShadow = true;
      root.add(base);

      const glass = new THREE.Mesh(new THREE.BoxGeometry(endWallLen, 0.72, 0.14), glassRailMat);
      glass.position.set(centerX, 0.8, zPos);
      glass.renderOrder = 2;
      root.add(glass);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(endWallLen, 0.12, 0.32), railFrameMat);
      cap.position.set(centerX, 1.18, zPos);
      root.add(cap);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(endWallLen - 0.2, 0.11, 0.08), stripMat);
      strip.position.set(centerX, 0.3, end * (hl + 0.01));
      root.add(strip);
    }
  }

  // Angled corner shock bumpers flush with exact physics bevel planes
  const cornerBumperMats: THREE.MeshStandardMaterial[] = [];
  const bev = ARENA.CORNER_BEVEL;
  const bevelLen = Math.hypot(bev, bev);
  const outShift = 0.24;
  const cornerConfigs = [
    { x: -hw + bev * 0.5 - outShift, z: -hl + bev * 0.5 - outShift, rot: Math.PI / 4, color: arena.p2Accent },
    { x: hw - bev * 0.5 + outShift, z: -hl + bev * 0.5 - outShift, rot: -Math.PI / 4, color: arena.p2Accent },
    { x: -hw + bev * 0.5 - outShift, z: hl - bev * 0.5 + outShift, rot: -Math.PI / 4, color: arena.p1Accent },
    { x: hw - bev * 0.5 + outShift, z: hl - bev * 0.5 + outShift, rot: Math.PI / 4, color: arena.p1Accent },
  ];
  for (const c of cornerConfigs) {
    const g = new THREE.Group();
    g.position.set(c.x, 0, c.z);
    g.rotation.y = c.rot;
    const body = new THREE.Mesh(new THREE.BoxGeometry(bevelLen + 0.35, 0.92, 0.42), railFrameMat);
    body.position.set(0, 0.46, 0);
    g.add(body);
    const glowMat = new THREE.MeshStandardMaterial({
      color: c.color,
      emissive: c.color,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.3,
    });
    cornerBumperMats.push(glowMat);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(bevelLen + 0.1, 0.22, 0.48), glowMat);
    pad.position.set(0, 0.32, 0);
    g.add(pad);
    root.add(g);
  }

  // Goal Portals
  const buildGoal = (end: 1 | -1, color: number): THREE.MeshBasicMaterial => {
    const gGroup = new THREE.Group();
    gGroup.position.set(0, 0, end * hl);
    if (end === -1) gGroup.rotation.y = Math.PI;
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x202632, roughness: 0.28, metalness: 0.88 });
    const accentMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.85,
      roughness: 0.25,
      metalness: 0.4,
    });
    const barMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.48, depthWrite: false });

    for (const s of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.28, 0.56), frameMat);
      pylon.position.set(s * (ghw + 0.22), 1.14, 0.18);
      pylon.castShadow = !isSoftwareGl;
      gGroup.add(pylon);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.04, 0.62), accentMat);
      trim.position.set(s * (ghw + 0.1), 1.06, 0.18);
      gGroup.add(trim);
    }

    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(ARENA.GOAL_WIDTH + 0.9, 0.38, 0.58), frameMat);
    crossbar.position.set(0, 2.2, 0.18);
    gGroup.add(crossbar);
    const crossbarGlow = new THREE.Mesh(new THREE.BoxGeometry(ARENA.GOAL_WIDTH + 0.3, 0.12, 0.64), accentMat);
    crossbarGlow.position.set(0, 2.06, 0.18);
    gGroup.add(crossbarGlow);

    const goalFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA.GOAL_WIDTH, ARENA.GOAL_DEPTH).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18 }),
    );
    goalFloor.position.set(0, 0.015, ARENA.GOAL_DEPTH * 0.5);
    gGroup.add(goalFloor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(ARENA.GOAL_WIDTH + 0.5, 2.2, 0.2), frameMat);
    backWall.position.set(0, 1.1, ARENA.GOAL_DEPTH);
    gGroup.add(backWall);

    for (let i = -4; i <= 4; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.02, 6), barMat);
      bar.position.set(i * (ghw / 4.2), 1.02, ARENA.GOAL_DEPTH - 0.16);
      gGroup.add(bar);
    }
    for (const h of [0.45, 0.95, 1.45, 1.85]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(ARENA.GOAL_WIDTH, 0.04, 0.04), barMat);
      hBar.position.set(0, h, ARENA.GOAL_DEPTH - 0.16);
      gGroup.add(hBar);
    }
    for (const s of [-1, 1]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.GOAL_DEPTH, 2.05), barMat);
      pane.rotation.y = Math.PI / 2;
      pane.position.set(s * ghw, 1.02, ARENA.GOAL_DEPTH * 0.5);
      gGroup.add(pane);
    }
    root.add(gGroup);
    return barMat;
  };

  const p1GoalBars = buildGoal(1, arena.p1Accent);
  const p2GoalBars = buildGoal(-1, arena.p2Accent);

  // Grandstands
  const tierMat = new THREE.MeshStandardMaterial({ color: 0x1b1d28, roughness: 0.78, metalness: 0.35 });
  for (let tier = 0; tier < 3; tier++) {
    const tOffset = tier * 1.65;
    const tY = -0.35 + tier * 1.05;
    const rx = hw + 3.2 + tOffset;
    const rz = hl + 3.6 + tOffset;
    for (const side of [-1, 1]) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, rz * 1.9), tierMat);
      stand.position.set(side * rx, tY, 0);
      stand.receiveShadow = true;
      root.add(stand);
    }
    for (const end of [-1, 1]) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(rx * 2.05, 0.9, 1.5), tierMat);
      stand.position.set(0, tY, end * rz);
      stand.receiveShadow = true;
      root.add(stand);
    }
  }

  // UPGRADED HUMAN SPECTATORS: Proper two-part InstancedMesh (shoulders/jersey torso + natural skin heads!)
  const torsoGeo = new THREE.BoxGeometry(0.46, 0.58, 0.28);
  const torsoMat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.08 });
  const headGeo = new THREE.SphereGeometry(0.18, 8, 6);
  const headMat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.02 });

  const crowdList: Array<{ x: number; y: number; z: number; rotY: number; team: 0 | 1 }> = [];
  for (let tier = 0; tier < 3; tier++) {
    const tOffset = tier * 1.65;
    const tY = 0.42 + tier * 1.05;
    const rx = hw + 3.2 + tOffset;
    const rz = hl + 3.6 + tOffset;
    for (const side of [-1, 1]) {
      for (let z = -rz + 2; z <= rz - 2; z += 1.35) {
        if (Math.random() < 0.14) continue;
        crowdList.push({
          x: side * (rx + (Math.random() - 0.5) * 0.28),
          y: tY,
          z: z + (Math.random() - 0.5) * 0.2,
          rotY: side === -1 ? Math.PI / 2 : -Math.PI / 2,
          team: z > 0 ? 1 : 0,
        });
      }
    }
    for (let x = -rx + 2; x <= rx - 2; x += 1.35) {
      if (Math.random() < 0.14) continue;
      crowdList.push({
        x: x + (Math.random() - 0.5) * 0.2,
        y: tY,
        z: -rz + (Math.random() - 0.5) * 0.28,
        rotY: 0,
        team: 0,
      });
    }
  }

  const crowdBodies = new THREE.InstancedMesh(torsoGeo, torsoMat, crowdList.length);
  const crowdHeads = new THREE.InstancedMesh(headGeo, headMat, crowdList.length);
  const crowdBaseY = new Float32Array(crowdList.length);
  const crowdPhase = new Float32Array(crowdList.length);
  const dummy = new THREE.Object3D();
  const cCol = new THREE.Color();
  const skinTones = [0xf2c9a5, 0xd89f74, 0xb97b52, 0xe8be9e, 0x8d5524];

  crowdList.forEach((p, i) => {
    crowdBaseY[i] = p.y;
    crowdPhase[i] = Math.random() * Math.PI * 2;
    const sc = 0.88 + Math.random() * 0.24;
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    crowdBodies.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, p.y + 0.44 * sc, p.z);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    crowdHeads.setMatrixAt(i, dummy.matrix);

    // Team jersey color with natural variety
    const baseHex = p.team === 1 ? arena.p1Accent : arena.p2Accent;
    cCol.setHex(baseHex).offsetHSL((Math.random() - 0.5) * 0.08, -0.1, (Math.random() - 0.5) * 0.22);
    if (Math.random() < 0.2) cCol.setHex(0xe2e8f0); // white jersey fans!
    crowdBodies.setColorAt(i, cCol);

    crowdHeads.setColorAt(i, cCol.setHex(skinTones[i % skinTones.length]));
  });
  crowdBodies.instanceMatrix.needsUpdate = true;
  if (crowdBodies.instanceColor) crowdBodies.instanceColor.needsUpdate = true;
  crowdHeads.instanceMatrix.needsUpdate = true;
  if (crowdHeads.instanceColor) crowdHeads.instanceColor.needsUpdate = true;
  crowdBodies.frustumCulled = false;
  crowdHeads.frustumCulled = false;
  root.add(crowdBodies, crowdHeads);

  // Towering Floodlight Pylons
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x262c3a, roughness: 0.45, metalness: 0.8 });
  const floodPanelMat = new THREE.MeshBasicMaterial({
    color: arenaId === 'arctic' ? 0xdff6ff : arenaId === 'tokyo' ? 0xffe0f5 : 0xfff3d6,
  });
  for (const fc of [
    { x: -(hw + 8.5), z: -(hl + 8.5) },
    { x: hw + 8.5, z: -(hl + 8.5) },
    { x: -(hw + 8.5), z: hl + 8.5 },
    { x: hw + 8.5, z: hl + 8.5 },
  ]) {
    const pylon = new THREE.Group();
    pylon.position.set(fc.x, -1.6, fc.z);
    pylon.lookAt(0, 0, 0);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.55, 16, 8), towerMat);
    pole.position.set(0, 8, -0.6); pole.rotation.x = 0.14;
    pylon.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.0, 0.65), towerMat);
    head.position.set(0, 15.6, 0.8); head.rotation.x = 0.45;
    pylon.add(head);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 1.5), floodPanelMat);
    panel.position.set(0, 15.48, 1.15); panel.rotation.x = 0.45;
    pylon.add(panel);
    root.add(pylon);
  }

  // Ambient floating particles (snowflakes in Arctic, magma embers in Magma, neon rain specks in Tokyo)
  const moteCount = 150;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * (ARENA.WIDTH + 16);
    motePos[i * 3 + 1] = 0.4 + Math.random() * 10;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * (ARENA.LENGTH + 16);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const dustMotes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: arena.dustHex,
      size: arenaId === 'arctic' ? 0.24 : 0.18,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  root.add(dustMotes);

  return {
    root,
    crowdBodies,
    crowdHeads,
    crowdBaseY,
    crowdPhase,
    p1GoalBars,
    p2GoalBars,
    cornerBumperMats,
    p1RailMat,
    p2RailMat,
    dustMotes,
  };
}

/**
 * UPGRADED HUMANOID ATHLETE MECH STRIKER with custom shop skins (Striker, Samurai, Valkyrie, Titan)!
 * Keeps exact circular collision footprint base flush with the court.
 */
export function buildStriker(
  team: 'p1' | 'p2',
  skinId: StrikerSkinId,
  teamColorHex: number,
  shadowTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
): StrikerVisual {
  const skin = SHOP_SKINS.find((s) => s.id === skinId) ?? SHOP_SKINS[0];
  const primaryHex = team === 'p1' ? skin.primaryHex : teamColorHex;
  const armorHex = team === 'p1' ? skin.armorHex : 0x261a14;
  const trimHex = team === 'p1' ? skin.trimHex : 0xf59e0b;
  const forwardSign = team === 'p1' ? -1 : 1;

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Soft contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA.PADDLE_RADIUS * 2.8, ARENA.PADDLE_RADIUS * 2.8),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.62 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // 1. Grounded Hover-Platform Base (matches exact physics radius!)
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x2b3140, roughness: 0.3, metalness: 0.88 });
  const baseMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(ARENA.PADDLE_RADIUS * 0.94, ARENA.PADDLE_RADIUS * 1.02, 0.16, 24),
    baseMat,
  );
  baseMesh.position.y = 0.1;
  baseMesh.castShadow = !isSoftwareGl;
  baseMesh.receiveShadow = true;
  body.add(baseMesh);

  // 2. Glowing hover ring
  const ringMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    emissive: primaryHex,
    emissiveIntensity: 1.75,
    roughness: 0.22,
    metalness: 0.35,
  });
  const hoverRing = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA.PADDLE_RADIUS * 0.98, 0.055, 10, 32),
    ringMat,
  );
  hoverRing.rotation.x = Math.PI / 2;
  hoverRing.position.y = 0.2;
  body.add(hoverRing);

  // 3. Curved Front Energy Striker Shield
  const bumperMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    emissive: primaryHex,
    emissiveIntensity: 0.95,
    roughness: 0.18,
    metalness: 0.72,
  });
  const bumper = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA.PADDLE_RADIUS * 0.92, 0.11, 10, 22, Math.PI * 0.78),
    bumperMat,
  );
  bumper.rotation.x = Math.PI / 2;
  bumper.rotation.z = forwardSign === -1 ? Math.PI * 0.11 : -Math.PI * 0.89;
  bumper.position.set(0, 0.34, forwardSign * 0.08);
  body.add(bumper);

  // 4. HUMANOID ATHLETE FIGURE standing heroically on the hover board!
  const athlete = new THREE.Group();
  athlete.position.y = 0.18;
  body.add(athlete);

  const armorMat = new THREE.MeshStandardMaterial({
    color: armorHex,
    roughness: skinId === 'valkyrie' ? 0.26 : 0.44,
    metalness: skinId === 'titan' ? 0.86 : 0.58,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.24,
    metalness: 0.82,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    emissive: primaryHex,
    emissiveIntensity: 2.1,
    roughness: 0.1,
    metalness: 0.2,
  });

  // Legs / hover boots in athletic stance
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.24), armorMat);
    leg.position.set(s * 0.23, 0.34, -forwardSign * 0.06);
    leg.rotation.x = forwardSign * 0.18;
    leg.castShadow = !isSoftwareGl;
    athlete.add(leg);

    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.26), trimMat);
    knee.position.set(s * 0.23, 0.36, forwardSign * 0.04);
    athlete.add(knee);
  }

  // Sculpted Torso / Jersey Chest
  const chestW = skinId === 'titan' ? 0.78 : 0.64;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(chestW, 0.72, 0.4), armorMat);
  torso.position.set(0, 0.94, 0);
  torso.rotation.x = forwardSign * 0.14; // aggressive lean forward!
  torso.castShadow = !isSoftwareGl;
  athlete.add(torso);

  // Glowing chest reactor core
  const reactor = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), coreMat);
  reactor.position.set(0, 0.98, forwardSign * 0.21);
  athlete.add(reactor);

  // Shoulder Pauldrons
  const shSize = skinId === 'titan' ? 0.34 : 0.24;
  for (const s of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(shSize, 12, 10), trimMat);
    pauldron.scale.set(1.15, 0.72, 0.95);
    pauldron.position.set(s * (chestW * 0.56), 1.18, 0);
    pauldron.castShadow = !isSoftwareGl;
    athlete.add(pauldron);
  }

  // Articulated Arms reaching forward to grip the striker shield (swing on hit!)
  const arms = new THREE.Group();
  arms.position.set(0, 1.05, 0);
  athlete.add(arms);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.62), armorMat);
    arm.position.set(s * 0.42, -0.14, forwardSign * 0.3);
    arm.rotation.y = s * forwardSign * -0.22;
    arm.rotation.x = forwardSign * 0.35;
    arms.add(arm);

    const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), coreMat);
    gauntlet.position.set(s * 0.36, -0.26, forwardSign * 0.56);
    arms.add(gauntlet);
  }

  // Head & Helmet
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), armorMat);
  head.position.set(0, 1.54, forwardSign * 0.04);
  head.castShadow = !isSoftwareGl;
  athlete.add(head);

  // Glowing Visor Strip
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.18), coreMat);
  visor.position.set(0, 1.55, forwardSign * 0.2);
  athlete.add(visor);

  // Skin-Specific Signature Accessories!
  if (skinId === 'samurai' && team === 'p1') {
    // Iconic wide conical Kasa hat + back crossed katanas!
    const hat = new THREE.Mesh(
      new THREE.ConeGeometry(0.68, 0.28, 12),
      new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.65, metalness: 0.3 }),
    );
    hat.position.set(0, 1.78, forwardSign * 0.03);
    athlete.add(hat);
    const hatRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.67, 0.025, 6, 20),
      trimMat,
    );
    hatRim.rotation.x = Math.PI / 2;
    hatRim.position.set(0, 1.65, forwardSign * 0.03);
    athlete.add(hatRim);
    for (const s of [-1, 1]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.15, 0.08), coreMat);
      blade.position.set(s * 0.18, 1.12, -forwardSign * 0.28);
      blade.rotation.z = s * 0.45;
      athlete.add(blade);
    }
  } else if (skinId === 'valkyrie' && team === 'p1') {
    // Swept translucent glowing angel/energy wings!
    const wingMat = new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.48), wingMat);
      wing.position.set(s * 0.72, 1.2, -forwardSign * 0.26);
      wing.rotation.y = s * forwardSign * 0.55;
      wing.rotation.z = s * -0.28;
      athlete.add(wing);
    }
  } else if (skinId === 'titan' && team === 'p1') {
    // Floating Golden Champion Crown Halo!
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.045, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 1.92, forwardSign * 0.02);
    athlete.add(halo);
  }

  // Rear Boost Thruster Flare
  const thrusterMat = new THREE.MeshBasicMaterial({
    color: primaryHex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const thruster = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.75, 10), thrusterMat);
  thruster.rotation.x = forwardSign === -1 ? Math.PI / 2 : -Math.PI / 2;
  thruster.position.set(0, 0.22, -forwardSign * (ARENA.PADDLE_RADIUS + 0.16));
  body.add(thruster);

  // Fire Shot Halo
  const fireHalo = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA.PADDLE_RADIUS * 1.18, 0.06, 8, 32),
    new THREE.MeshBasicMaterial({
      color: 0xff6a1a,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  fireHalo.rotation.x = Math.PI / 2;
  fireHalo.position.y = 0.36;
  fireHalo.visible = false;
  root.add(fireHalo);

  // Mega Shield indicator
  const megaScaleRing = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.PADDLE_RADIUS * 0.98, ARENA.PADDLE_RADIUS * 1.12, 32),
    new THREE.MeshBasicMaterial({ color: 0xc084fc, side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthWrite: false }),
  );
  megaScaleRing.rotation.x = -Math.PI / 2;
  megaScaleRing.position.y = 0.05;
  megaScaleRing.visible = false;
  root.add(megaScaleRing);

  // Ice Freeze crystal cage
  const iceCage = new THREE.Group();
  const iceMain = new THREE.Mesh(
    new THREE.OctahedronGeometry(ARENA.PADDLE_RADIUS * 1.24, 0),
    new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.45,
      roughness: 0.12,
      flatShading: true,
      depthWrite: false,
    }),
  );
  iceMain.scale.set(1.0, 1.35, 1.0);
  iceMain.position.y = 0.95;
  iceCage.add(iceMain);
  iceCage.visible = false;
  root.add(iceCage);

  return {
    root,
    body,
    athlete,
    arms,
    coreMat,
    ringMat,
    bumperMat,
    thrusterMat,
    iceCage,
    fireHalo,
    megaScaleRing,
    shadow,
  };
}

export function buildSolarBall(
  ballSkin: BallSkinId,
  maxAnisotropy: number,
  shadowTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
): BallVisual {
  const skin = SHOP_BALLS.find((b) => b.id === ballSkin) ?? SHOP_BALLS[0];
  const root = new THREE.Group();
  const coreTex = createBallCoreTexture(ballSkin, maxAnisotropy);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA.BALL_RADIUS * 3.1, ARENA.BALL_RADIUS * 3.1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.62 }),
  );
  shadow.position.y = 0.028;
  root.add(shadow);

  // Crisp ground tracker ring for instant 3D depth clarity
  const tracker = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.BALL_RADIUS * 0.94, ARENA.BALL_RADIUS * 1.18, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: skin.ringHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  tracker.position.y = 0.036;
  root.add(tracker);

  const coreMat = new THREE.MeshStandardMaterial({
    map: coreTex,
    color: 0xffffff,
    emissive: skin.emissiveHex,
    emissiveMap: coreTex,
    emissiveIntensity: 1.75,
    roughness: 0.25,
    metalness: 0.08,
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(ARENA.BALL_RADIUS * 0.88, 28, 22), coreMat);
  core.position.y = ARENA.BALL_RADIUS + 0.06;
  core.castShadow = !isSoftwareGl;
  root.add(core);

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: skin.ringHex,
    emissive: skin.emissiveHex,
    emissiveIntensity: 0.5,
    transparent: true,
    opacity: 0.36,
    roughness: 0.08,
    clearcoat: isSoftwareGl ? 0 : 1.0,
    depthWrite: false,
  });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(ARENA.BALL_RADIUS, 24, 18), shellMat);
  shell.position.y = ARENA.BALL_RADIUS + 0.06;
  shell.renderOrder = 4;
  root.add(shell);

  const ringMat = new THREE.MeshBasicMaterial({
    color: skin.ringHex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(ARENA.BALL_RADIUS * 1.16, 0.028, 6, 32), ringMat);
  ringA.position.y = ARENA.BALL_RADIUS + 0.06;
  root.add(ringA);

  const ringB = new THREE.Mesh(new THREE.TorusGeometry(ARENA.BALL_RADIUS * 1.08, 0.022, 6, 28), ringMat);
  ringB.position.y = ARENA.BALL_RADIUS + 0.06;
  ringB.rotation.x = Math.PI / 2;
  root.add(ringB);

  const light = new THREE.PointLight(skin.emissiveHex, 6.2, 12, 1.5);
  light.position.y = ARENA.BALL_RADIUS + 0.45;
  root.add(light);

  return { root, core, coreMat, shellMat, ringA, ringB, light, shadow };
}

export function buildPowerUpMesh(type: PowerUpType): PowerUpVisual {
  const meta = POWERUP_META[type];
  const root = new THREE.Group();
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.46, 0),
    new THREE.MeshStandardMaterial({
      color: meta.colorHex,
      emissive: meta.colorHex,
      emissiveIntensity: 1.55,
      roughness: 0.16,
      metalness: 0.35,
      flatShading: true,
    }),
  );
  crystal.position.y = 0.82;
  root.add(crystal);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.04, 8, 24),
    new THREE.MeshBasicMaterial({
      color: meta.colorHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  ring.position.y = 0.82;
  root.add(ring);

  const beacon = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.72, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: meta.colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  beacon.position.y = 0.03;
  root.add(beacon);

  const light = new THREE.PointLight(meta.colorHex, 3.2, 6, 1.8);
  light.position.y = 0.9;
  root.add(light);

  return { root, crystal, ring, beacon, light };
}

export function makeSharedShadowTexture(): THREE.CanvasTexture {
  return createContactShadowTexture();
}
