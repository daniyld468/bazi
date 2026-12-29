import * as THREE from 'three';
import {
  createArmorNormalTexture,
  createArmorRoughnessTexture,
  createBallCoreTexture,
  createBallNormalTexture,
  createBallRoughnessTexture,
  createContactShadowTexture,
  createCourtRoughnessTexture,
  createCourtTexture,
  createGroundTexture,
  createHexShieldTexture,
  createLedBoardTexture,
  createSkyDomeTexture,
  createSkyscraperTexture,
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
  torsoGroup: THREE.Group;
  arms: THREE.Group;
  cape: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshStandardMaterial;
  bumperMat: THREE.MeshStandardMaterial;
  thrusterMat: THREE.MeshBasicMaterial;
  thrusterCones: THREE.Mesh[];
  iceCage: THREE.Group;
  fireHalo: THREE.Mesh;
  aimLaser: THREE.Mesh;
  megaScaleRing: THREE.Mesh;
  shadow: THREE.Mesh;
}

export interface BallVisual {
  root: THREE.Group;
  core: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  shellMat: THREE.MeshPhysicalMaterial;
  auraMat: THREE.MeshBasicMaterial;
  glowFloorMat: THREE.MeshBasicMaterial;
  ringA: THREE.Mesh;
  ringB: THREE.Mesh;
  light: THREE.PointLight;
  shadow: THREE.Mesh;
  tracker: THREE.Mesh;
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
  ledBoardTex: THREE.CanvasTexture;
  dustMotes: THREE.Points;
  floodCones: THREE.MeshBasicMaterial[];
  skyBeams: THREE.Group[];
  centerHalo: THREE.Mesh;
  lavaMat: THREE.MeshBasicMaterial | null;
}

export interface PowerUpVisual {
  root: THREE.Group;
  crystal: THREE.Mesh;
  ring: THREE.Mesh;
  beacon: THREE.Mesh;
  light: THREE.PointLight;
}

// Reusable sculpted torso profile (broad athletic V-taper chest + slim waist + beveled collar)
function createAthleteTorsoGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, -0.34),
    new THREE.Vector2(0.22, -0.32), // pelvis base
    new THREE.Vector2(0.21, -0.14), // slim waist
    new THREE.Vector2(0.27, 0.04),  // lower ribcage
    new THREE.Vector2(0.35, 0.24),  // broad chest
    new THREE.Vector2(0.32, 0.36),  // shoulder taper
    new THREE.Vector2(0.14, 0.41),  // neck collar
    new THREE.Vector2(0.01, 0.42),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.scale(1.06, 1.0, 0.68); // broader side-to-side, athletic front-to-back depth
  geo.computeVertexNormals();
  return geo;
}

const SHARED_TORSO_GEO = createAthleteTorsoGeometry();

// Beveled sculpted front breastplate ExtrudeGeometry (gives sharp AAA silhouette edges!)
function createChestArmorGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.24, 0.28);
  s.lineTo(-0.08, 0.34);
  s.lineTo(0.08, 0.34);
  s.lineTo(0.24, 0.28);
  s.lineTo(0.29, 0.08);
  s.lineTo(0.18, -0.14);
  s.lineTo(0, -0.2);
  s.lineTo(-0.18, -0.14);
  s.lineTo(-0.29, 0.08);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

// Sculpted aerodynamic shoulder blade / fin ExtrudeGeometry
function createWingFinGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.82, 0.22);
  s.lineTo(0.95, 0.14);
  s.lineTo(0.68, -0.02);
  s.lineTo(0.06, -0.08);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  geo.computeVertexNormals();
  return geo;
}

// Sculpted helmet crest ExtrudeGeometry
function createHelmetCrestGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.26, 0.02);
  s.lineTo(0.32, 0.12);
  s.lineTo(0.08, 0.22);
  s.lineTo(-0.22, 0.14);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.center();
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

const SHARED_CHEST_GEO = createChestArmorGeometry();
const SHARED_WING_FIN_GEO = createWingFinGeometry();
const SHARED_CREST_GEO = createHelmetCrestGeometry();

let cachedArmorNormal: THREE.CanvasTexture | null = null;
let cachedArmorRough: THREE.CanvasTexture | null = null;
let cachedBallNormal: THREE.CanvasTexture | null = null;
let cachedBallRough: THREE.CanvasTexture | null = null;

function getSharedPbrMaps(maxAnisotropy: number) {
  if (!cachedArmorNormal) cachedArmorNormal = createArmorNormalTexture(maxAnisotropy);
  if (!cachedArmorRough) cachedArmorRough = createArmorRoughnessTexture(maxAnisotropy);
  if (!cachedBallNormal) cachedBallNormal = createBallNormalTexture(maxAnisotropy);
  if (!cachedBallRough) cachedBallRough = createBallRoughnessTexture(maxAnisotropy);
  return {
    armorNormal: cachedArmorNormal,
    armorRough: cachedArmorRough,
    ballNormal: cachedBallNormal,
    ballRough: cachedBallRough,
  };
}

export function buildEnvironment(
  arenaId: ArenaId,
  maxAnisotropy: number,
): { root: THREE.Group; lavaMat: THREE.MeshBasicMaterial | null; dispose: () => void } {
  const arena = SHOP_ARENAS.find((a) => a.id === arenaId) ?? SHOP_ARENAS[0];
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  let lavaMat: THREE.MeshBasicMaterial | null = null;

  // Sky Dome
  const skyGeo = new THREE.SphereGeometry(170, 32, 20);
  const skyTex = createSkyDomeTexture(arenaId);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.rotation.y = -Math.PI * 0.5;
  root.add(sky);
  disposables.push(skyGeo, skyTex, skyMat);

  // Sculpted Horizon Terrain Floor (optimized segments for silky mobile FPS)
  const groundGeo = new THREE.PlaneGeometry(280, 280, 28, 28);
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
        : Math.sin(x * 0.085 + z * 0.04) * 2.3 +
          Math.cos(z * 0.065 - x * 0.05) * 1.8 +
          Math.sin((x + z) * 0.14) * 0.6;
    pos.setY(i, -2.6 + bowl * (wave + (arenaId === 'tokyo' ? 0 : dist * 0.072)));
  }
  groundGeo.computeVertexNormals();

  const groundTex = createGroundTexture(arenaId, maxAnisotropy);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: arenaId === 'arctic' ? 0.36 : arenaId === 'tokyo' ? 0.24 : 0.88,
    metalness: arenaId === 'tokyo' ? 0.68 : arenaId === 'arctic' ? 0.18 : 0.05,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  root.add(ground);
  disposables.push(groundGeo, groundTex, groundMat);

  if (arenaId === 'tokyo') {
    // Detailed illuminated skyscraper skyline using lit window texture!
    const bGeo = new THREE.BoxGeometry(1, 1, 1);
    bGeo.translate(0, 0.5, 0);
    const winTex = createSkyscraperTexture(maxAnisotropy);
    const bMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: winTex,
      emissive: 0x3b2a5e,
      emissiveMap: winTex,
      emissiveIntensity: 0.9,
      roughness: 0.32,
      metalness: 0.72,
    });
    const winMatCyan = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const winMatPink = new THREE.MeshBasicMaterial({ color: 0xec4899 });
    const count = 38;
    const buildings = new THREE.InstancedMesh(bGeo, bMat, count);
    const dummy = new THREE.Object3D();
    const stripGeo = new THREE.BoxGeometry(0.32, 1, 0.32);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
      const r = 36 + Math.random() * 48;
      const w = 4.4 + Math.random() * 6.8;
      const h = 14 + Math.random() * 38;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      dummy.position.set(px, -2.6, pz);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      buildings.setMatrixAt(i, dummy.matrix);

      if (i % 2 === 0) {
        const strip = new THREE.Mesh(stripGeo, i % 4 === 0 ? winMatCyan : winMatPink);
        strip.scale.y = h * 0.86;
        strip.position.set(px * 0.93, h * 0.43 - 2.6, pz * 0.93);
        root.add(strip);
      }
    }
    buildings.instanceMatrix.needsUpdate = true;
    buildings.computeBoundingSphere();
    root.add(buildings);

    // Tehran skyline + turquoise/gold Azadi-inspired arch monument!
    const winMatGold = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const archGroup = new THREE.Group();
    const archMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.42,
      metalness: 0.2,
    });
    const pillarGeo = new THREE.CylinderGeometry(1.1, 2.8, 18, 6);
    const leftP = new THREE.Mesh(pillarGeo, archMat);
    leftP.position.set(-6.5, 6.4, 0);
    leftP.rotation.z = -0.14;
    const rightP = new THREE.Mesh(pillarGeo, archMat);
    rightP.position.set(6.5, 6.4, 0);
    rightP.rotation.z = 0.14;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(14.5, 3.2, 4.2), archMat);
    bridge.position.set(0, 13.8, 0);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.5, 4.8, 8), archMat);
    crown.position.set(0, 17.6, 0);
    const glowBand = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.45, 4.5), winMatCyan);
    glowBand.position.set(0, 12.2, 0);
    archGroup.add(leftP, rightP, bridge, crown, glowBand);
    archGroup.position.set(0, -2.6, -42);
    root.add(archGroup);

    const holoGeo = new THREE.TorusGeometry(28, 0.18, 6, 48);
    holoGeo.rotateX(Math.PI / 2);
    const holoMat = new THREE.MeshBasicMaterial({
      color: 0x14b8a6,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
    });
    const holo = new THREE.Mesh(holoGeo, holoMat);
    holo.position.y = 24;
    root.add(holo);
    disposables.push(bGeo, winTex, bMat, winMatCyan, winMatPink, winMatGold, stripGeo, archMat, pillarGeo, holoGeo, holoMat);
  } else {
    // Iranian arena perimeter silhouettes:
    // desert = Yazd Wind-Catchers (بادگیر), arctic = Isfahan Turquoise Domes (گنبد فیروزه‌ای), magma = Persepolis Columns & Fire Altars
    const spireGeo =
      arenaId === 'arctic'
        ? new THREE.SphereGeometry(1, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65)
        : arenaId === 'magma'
          ? new THREE.CylinderGeometry(0.62, 0.78, 1, 10)
          : new THREE.BoxGeometry(1, 1, 1);
    if (arenaId !== 'arctic') spireGeo.translate(0, 0.5, 0);
    const spireMat = new THREE.MeshStandardMaterial({
      color: arenaId === 'arctic' ? 0x14b8a6 : arenaId === 'magma' ? 0x5c4033 : 0xb58352,
      roughness: arenaId === 'arctic' ? 0.2 : 0.82,
      metalness: arenaId === 'arctic' ? 0.45 : 0.1,
      emissive: arenaId === 'magma' ? 0x451205 : arenaId === 'arctic' ? 0x063742 : 0x261206,
      emissiveIntensity: arenaId === 'magma' ? 0.42 : arenaId === 'arctic' ? 0.35 : 0.15,
    });
    const spireCount = 22;
    const spires = new THREE.InstancedMesh(spireGeo, spireMat, spireCount);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < spireCount; i++) {
      const a = (i / spireCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.09;
      const r = 36 + (i % 3) * 11;
      const h = arenaId === 'arctic' ? 5.5 + (i % 3) * 2.2 : 12 + (i % 4) * 4.5;
      const w = arenaId === 'arctic' ? 4.4 + (i % 3) * 1.4 : arenaId === 'magma' ? 2.2 : 3.0 + (i % 2) * 1.2;
      dummy.position.set(
        Math.cos(a) * r,
        arenaId === 'arctic' ? 0.8 : -2.6,
        Math.sin(a) * r,
      );
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(w, h, arenaId === 'desert' ? w * 0.58 : w);
      dummy.updateMatrix();
      spires.setMatrixAt(i, dummy.matrix);
      if (arenaId === 'arctic') {
        color.setHex(i % 2 === 0 ? 0x14b8a6 : 0x0284c7);
      } else if (arenaId === 'magma') {
        color.setHex(i % 2 === 0 ? 0x6b4c3b : 0x4a342a);
      } else {
        color.setHex(i % 2 === 0 ? 0xc28f5e : 0xa67346);
      }
      spires.setColorAt(i, color);
    }
    spires.instanceMatrix.needsUpdate = true;
    if (spires.instanceColor) spires.instanceColor.needsUpdate = true;
    spires.computeBoundingSphere();
    root.add(spires);
    disposables.push(spireGeo, spireMat);

    // Arena signature atmospheric Iranian accents
    if (arenaId === 'magma') {
      const lavaGeo = new THREE.RingGeometry(22.5, 33, 44);
      lavaGeo.rotateX(-Math.PI / 2);
      lavaMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 });
      const lava = new THREE.Mesh(lavaGeo, lavaMat);
      lava.position.y = -2.18;
      root.add(lava);
      // 4 Persepolis Brass Fire Altars (آتشدان) at arena corners
      const bowlGeo = new THREE.CylinderGeometry(1.4, 0.75, 1.3, 8);
      const flameGeo = new THREE.ConeGeometry(0.95, 2.5, 7);
      const bowlMat = new THREE.MeshStandardMaterial({ color: 0x78350f, metalness: 0.8, roughness: 0.28 });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 });
      for (const [fx, fz] of [[-12, -16], [12, -16], [-12, 16], [12, 16]]) {
        const bowl = new THREE.Mesh(bowlGeo, bowlMat);
        bowl.position.set(fx, 1.4, fz);
        const flame = new THREE.Mesh(flameGeo, flameMat);
        flame.position.set(fx, 3.1, fz);
        root.add(bowl, flame);
      }
      disposables.push(lavaGeo, lavaMat, bowlGeo, flameGeo, bowlMat, flameMat);
    } else if (arenaId === 'arctic') {
      const haloGeo = new THREE.TorusGeometry(30, 0.22, 6, 48);
      haloGeo.rotateX(Math.PI / 2);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.y = 22;
      root.add(halo);
      disposables.push(haloGeo, haloMat);
    }
  }

  return {
    root,
    lavaMat,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function buildStadium(
  arenaId: ArenaId,
  maxAnisotropy: number,
  isLowPerf: boolean,
): StadiumVisual {
  const arena = SHOP_ARENAS.find((a) => a.id === arenaId) ?? SHOP_ARENAS[0];
  const root = new THREE.Group();
  const hw = ARENA.HALF_W;
  const hl = ARENA.HALF_L;
  const ghw = ARENA.GOAL_HALF_W;

  // Sub-deck metallic plinth with beveled trim
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(ARENA.WIDTH + 3.6, 2.8, ARENA.LENGTH + 5.6),
    new THREE.MeshStandardMaterial({ color: 0x151923, roughness: 0.56, metalness: 0.78 }),
  );
  plinth.position.y = -1.48;
  plinth.receiveShadow = true;
  root.add(plinth);

  const plinthTrim = new THREE.Mesh(
    new THREE.BoxGeometry(ARENA.WIDTH + 4.0, 0.18, ARENA.LENGTH + 6.0),
    new THREE.MeshStandardMaterial({
      color: 0x2c3448,
      emissive: arena.p1Accent,
      emissiveIntensity: 0.22,
      roughness: 0.35,
      metalness: 0.85,
    }),
  );
  plinthTrim.position.y = -0.14;
  root.add(plinthTrim);

  // Main pitch — fast MeshStandardMaterial on mobile avoids double PBR clearcoat overdraw
  const courtTex = createCourtTexture(arenaId, maxAnisotropy);
  const roughTex = createCourtRoughnessTexture(maxAnisotropy);
  const court = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA.WIDTH, ARENA.LENGTH).rotateX(-Math.PI / 2),
    isLowPerf
      ? new THREE.MeshStandardMaterial({
          map: courtTex,
          roughnessMap: roughTex,
          roughness: arenaId === 'arctic' ? 0.18 : 0.28,
          metalness: 0.25,
        })
      : new THREE.MeshPhysicalMaterial({
          map: courtTex,
          roughnessMap: roughTex,
          roughness: arenaId === 'arctic' ? 0.15 : 0.26,
          metalness: 0.24,
          clearcoat: 0.78,
          clearcoatRoughness: 0.14,
        }),
  );
  court.receiveShadow = !isLowPerf;
  root.add(court);

  // Perimeter rails, glass panels & animated LED sponsor boards
  const railFrameMat = new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.32, metalness: 0.86 });
  const glassRailMat = isLowPerf
    ? new THREE.MeshStandardMaterial({
        color: 0xd9f2ff,
        transparent: true,
        opacity: 0.18,
        roughness: 0.18,
        metalness: 0.15,
        depthWrite: false,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xd9f2ff,
        transparent: true,
        opacity: 0.22,
        roughness: 0.08,
        metalness: 0.1,
        depthWrite: false,
      });
  const p1RailMat = new THREE.MeshStandardMaterial({
    color: arena.p1Accent,
    emissive: arena.p1Accent,
    emissiveIntensity: 1.65,
    roughness: 0.25,
    metalness: 0.4,
  });
  const p2RailMat = new THREE.MeshStandardMaterial({
    color: arena.p2Accent,
    emissive: arena.p2Accent,
    emissiveIntensity: 1.65,
    roughness: 0.25,
    metalness: 0.4,
  });

  const ledBoardTex = createLedBoardTexture(arenaId, maxAnisotropy);
  const ledBoardMat = new THREE.MeshBasicMaterial({ map: ledBoardTex });

  for (const side of [-1, 1]) {
    const xPos = side * (hw + 0.28);
    const len = ARENA.LENGTH - ARENA.CORNER_BEVEL * 2 + 0.6;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, len), railFrameMat);
    base.position.set(xPos, 0.22, 0);
    base.castShadow = !isLowPerf;
    base.receiveShadow = true;
    root.add(base);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, len - 0.6), glassRailMat);
    glass.position.set(xPos, 0.8, 0);
    glass.renderOrder = 2;
    root.add(glass);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, len - 0.3), railFrameMat);
    cap.position.set(xPos, 1.18, 0);
    root.add(cap);

    // Pro vertical glass stanchion posts
    for (let z = -9; z <= 9; z += 4.5) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 0.18), railFrameMat);
      post.position.set(xPos, 0.6, z);
      root.add(post);
    }

    // Animated LED sponsor ribbon outside side rail
    const ledBoard = new THREE.Mesh(new THREE.PlaneGeometry(len - 1.2, 0.62), ledBoardMat);
    ledBoard.position.set(side * (hw + 1.05), 0.36, 0);
    ledBoard.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    root.add(ledBoard);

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
      base.castShadow = !isLowPerf;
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
    const body = new THREE.Mesh(new THREE.BoxGeometry(bevelLen + 0.35, 0.96, 0.42), railFrameMat);
    body.position.set(0, 0.48, 0);
    g.add(body);
    const glowMat = new THREE.MeshStandardMaterial({
      color: c.color,
      emissive: c.color,
      emissiveIntensity: 1.5,
      roughness: 0.22,
      metalness: 0.32,
    });
    cornerBumperMats.push(glowMat);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(bevelLen + 0.12, 0.24, 0.48), glowMat);
    pad.position.set(0, 0.32, 0);
    g.add(pad);
    root.add(g);
  }

  // UPGRADED PRO GOAL PORTALS with curved tubular steel back arches!
  const buildGoal = (end: 1 | -1, color: number): THREE.MeshBasicMaterial => {
    const gGroup = new THREE.Group();
    gGroup.position.set(0, 0, end * hl);
    if (end === -1) gGroup.rotation.y = Math.PI;
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.88 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e2433, roughness: 0.35, metalness: 0.85 });
    const accentMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.9,
      roughness: 0.22,
      metalness: 0.4,
    });
    const barMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.52, depthWrite: false });

    // Rounded cylindrical steel goalposts + glowing inner strips
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 2.28, 12), frameMat);
      post.position.set(s * (ghw + 0.14), 1.14, 0.08);
      post.castShadow = !isLowPerf;
      gGroup.add(post);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.02, 0.48), accentMat);
      trim.position.set(s * (ghw + 0.28), 1.02, 0.14);
      gGroup.add(trim);

      // Curved tubular back arch stanchion (pro hockey/soccer frame!)
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * (ghw + 0.14), 2.18, 0.08),
        new THREE.Vector3(s * (ghw + 0.12), 2.08, ARENA.GOAL_DEPTH * 0.72),
        new THREE.Vector3(s * (ghw + 0.1), 1.15, ARENA.GOAL_DEPTH + 0.02),
        new THREE.Vector3(s * (ghw + 0.1), 0.08, ARENA.GOAL_DEPTH + 0.02),
      ]);
      const arch = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.075, 8, false), darkMetal);
      gGroup.add(arch);
    }

    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, ARENA.GOAL_WIDTH + 0.56, 12), frameMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, 2.22, 0.08);
    gGroup.add(crossbar);

    const crossbarGlow = new THREE.Mesh(new THREE.BoxGeometry(ARENA.GOAL_WIDTH + 0.25, 0.1, 0.42), accentMat);
    crossbarGlow.position.set(0, 2.34, 0.1);
    gGroup.add(crossbarGlow);

    const goalFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA.GOAL_WIDTH, ARENA.GOAL_DEPTH).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22 }),
    );
    goalFloor.position.set(0, 0.018, ARENA.GOAL_DEPTH * 0.5);
    gGroup.add(goalFloor);

    // Goal-line glowing bar right on the threshold
    const goalLine = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA.GOAL_WIDTH, 0.14).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 }),
    );
    goalLine.position.set(0, 0.024, 0);
    gGroup.add(goalLine);

    // Sleek net mesh bars
    for (let i = -5; i <= 5; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.08, 6), barMat);
      bar.position.set(i * (ghw / 5.1), 1.05, ARENA.GOAL_DEPTH - 0.08);
      gGroup.add(bar);
    }
    for (const h of [0.42, 0.88, 1.34, 1.8]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(ARENA.GOAL_WIDTH, 0.032, 0.032), barMat);
      hBar.position.set(0, h, ARENA.GOAL_DEPTH - 0.08);
      gGroup.add(hBar);
    }
    // Roof net
    const roofNet = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA.GOAL_WIDTH, ARENA.GOAL_DEPTH).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }),
    );
    roofNet.position.set(0, 2.1, ARENA.GOAL_DEPTH * 0.5);
    gGroup.add(roofNet);

    for (const s of [-1, 1]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.GOAL_DEPTH, 2.08), barMat);
      pane.rotation.y = Math.PI / 2;
      pane.position.set(s * ghw, 1.04, ARENA.GOAL_DEPTH * 0.5);
      gGroup.add(pane);
    }
    root.add(gGroup);
    return barMat;
  };

  const p1GoalBars = buildGoal(1, arena.p1Accent);
  const p2GoalBars = buildGoal(-1, arena.p2Accent);

  // Grandstands with glowing tier riser accents
  const tierMat = new THREE.MeshStandardMaterial({ color: 0x191c28, roughness: 0.78, metalness: 0.35 });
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

  // SWEEPING ARCHITECTURAL STADIUM CANOPY ARCHES (unforgettable AAA silhouette!)
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x222938, roughness: 0.38, metalness: 0.86 });
  for (const side of [-1, 1]) {
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * (hw + 8.5), -1.0, -(hl + 7.5)),
      new THREE.Vector3(side * (hw + 10.5), 11.2, -(hl * 0.45)),
      new THREE.Vector3(side * (hw + 11.0), 13.5, 0),
      new THREE.Vector3(side * (hw + 10.5), 11.2, hl * 0.45),
      new THREE.Vector3(side * (hw + 8.5), -1.0, hl + 7.5),
    ]);
    const archMesh = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 28, 0.42, 8, false), trussMat);
    root.add(archMesh);

    const neonAccent = new THREE.Mesh(
      new THREE.TubeGeometry(archCurve, 24, 0.1, 6, false),
      new THREE.MeshBasicMaterial({ color: side === -1 ? arena.p2Accent : arena.p1Accent }),
    );
    neonAccent.position.x = -side * 0.42;
    root.add(neonAccent);
  }

  // Two-part human spectators with natural variety
  const torsoGeo = new THREE.CapsuleGeometry(0.19, 0.24, 4, 8);
  const torsoMat = new THREE.MeshStandardMaterial({ roughness: 0.68, metalness: 0.08 });
  const headGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const headMat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.02 });

  const crowdStep = isLowPerf ? 2.2 : 1.45;
  const crowdList: Array<{ x: number; y: number; z: number; rotY: number; team: 0 | 1 }> = [];
  for (let tier = 0; tier < 3; tier++) {
    const tOffset = tier * 1.65;
    const tY = 0.45 + tier * 1.05;
    const rx = hw + 3.2 + tOffset;
    const rz = hl + 3.6 + tOffset;
    for (const side of [-1, 1]) {
      for (let z = -rz + 2; z <= rz - 2; z += crowdStep) {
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
    for (let x = -rx + 2; x <= rx - 2; x += crowdStep) {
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
    const sc = 0.88 + Math.random() * 0.26;
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    crowdBodies.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, p.y + 0.42 * sc, p.z);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    crowdHeads.setMatrixAt(i, dummy.matrix);

    const baseHex = p.team === 1 ? arena.p1Accent : arena.p2Accent;
    cCol.setHex(baseHex).offsetHSL((Math.random() - 0.5) * 0.08, -0.1, (Math.random() - 0.5) * 0.22);
    if (Math.random() < 0.22) cCol.setHex(0xe2e8f0);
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

  // Towering Floodlight Pylons WITH soft volumetric light cones!
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x262c3a, roughness: 0.42, metalness: 0.84 });
  const floodColorHex = arenaId === 'arctic' ? 0xcffafe : arenaId === 'tokyo' ? 0xf5d0fe : 0xfff3d6;
  const floodPanelMat = new THREE.MeshBasicMaterial({ color: floodColorHex });
  const floodCones: THREE.MeshBasicMaterial[] = [];

  for (const fc of [
    { x: -(hw + 8.5), z: -(hl + 8.5) },
    { x: hw + 8.5, z: -(hl + 8.5) },
    { x: -(hw + 8.5), z: hl + 8.5 },
    { x: hw + 8.5, z: hl + 8.5 },
  ]) {
    const pylon = new THREE.Group();
    pylon.position.set(fc.x, -1.6, fc.z);
    pylon.lookAt(0, 0, 0);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.58, 16, 10), towerMat);
    pole.position.set(0, 8, -0.6); pole.rotation.x = 0.14;
    pylon.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.0, 0.72), towerMat);
    head.position.set(0, 15.6, 0.8); head.rotation.x = 0.45;
    pylon.add(head);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 1.55), floodPanelMat);
    panel.position.set(0, 15.48, 1.18); panel.rotation.x = 0.45;
    pylon.add(panel);

    // Volumetric soft floodlight beam cone toward center pitch!
    if (!isLowPerf) {
      const coneMat = new THREE.MeshBasicMaterial({
        color: floodColorHex,
        transparent: true,
        opacity: 0.048,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      floodCones.push(coneMat);
      const beam = new THREE.Mesh(new THREE.ConeGeometry(7.2, 24, 16, 1, true), coneMat);
      beam.position.set(0, 8.8, 9.6);
      beam.rotation.x = -0.92;
      pylon.add(beam);
    }

    root.add(pylon);
  }

  // Ambient floating particles (snowflakes, embers, neon rain specks, desert motes)
  const moteCount = isLowPerf ? 95 : 165;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * (ARENA.WIDTH + 18);
    motePos[i * 3 + 1] = 0.4 + Math.random() * 11;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * (ARENA.LENGTH + 18);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const dustMotes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: arena.dustHex,
      size: arenaId === 'arctic' ? 0.25 : 0.19,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  root.add(dustMotes);

  // Under-pitch futuristic glowing energy apron
  const apronMat = new THREE.MeshBasicMaterial({
    color: arena.p1Accent,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const apron = new THREE.Mesh(
    new THREE.RingGeometry(11.6, 15.2, 40).rotateX(-Math.PI / 2),
    apronMat,
  );
  apron.scale.set(0.75, 1, 1.05);
  apron.position.y = -0.32;
  root.add(apron);

  // Floating holographic center halo ring high above the stadium
  const centerHalo = new THREE.Mesh(
    new THREE.TorusGeometry(9.8, 0.14, 10, 64).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: arena.p2Accent,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  centerHalo.position.y = 14.2;
  root.add(centerHalo);

  // Sweeping sky searchlight beams (dramatic cinema stadium atmosphere!)
  const skyBeams: THREE.Group[] = [];
  if (!isLowPerf) {
    const skyBeamMat = new THREE.MeshBasicMaterial({
      color: arena.p1Accent,
      transparent: true,
      opacity: 0.065,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const skyBeamMatB = new THREE.MeshBasicMaterial({
      color: arena.p2Accent,
      transparent: true,
      opacity: 0.06,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamCoords = [
      { x: -16, z: -18, mat: skyBeamMat },
      { x: 16, z: -18, mat: skyBeamMatB },
      { x: -16, z: 18, mat: skyBeamMatB },
      { x: 16, z: 18, mat: skyBeamMat },
    ];
    for (const bc of beamCoords) {
      const pivot = new THREE.Group();
      pivot.position.set(bc.x, -1.2, bc.z);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(4.8, 38, 12, 1, true), bc.mat);
      cone.position.y = 19;
      pivot.add(cone);
      skyBeams.push(pivot);
      root.add(pivot);
    }
  }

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
    ledBoardTex,
    dustMotes,
    floodCones,
    skyBeams,
    centerHalo,
    lavaMat: null,
  };
}

/**
 * ULTRA-REALISTIC SCULPTED HUMANOID ATHLETE MECH STRIKER
 * Built from LatheGeometry torso, CapsuleGeometry articulated limbs, titanium joints,
 * carbon-weave armor bump map, jetpack thrusters, flowing cape, and signature hero skins!
 */
export function buildStriker(
  team: 'p1' | 'p2',
  skinId: StrikerSkinId,
  teamColorHex: number,
  shadowTex: THREE.CanvasTexture,
  isLowPerf: boolean,
  maxAnisotropy = 4,
): StrikerVisual {
  const skin = SHOP_SKINS.find((s) => s.id === skinId) ?? SHOP_SKINS[0];
  const primaryHex = team === 'p1' ? skin.primaryHex : teamColorHex;
  const armorHex = team === 'p1' ? skin.armorHex : 0x241914;
  const trimHex = team === 'p1' ? skin.trimHex : 0xf59e0b;
  const forwardSign = team === 'p1' ? -1 : 1;

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Soft contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA.PADDLE_RADIUS * 2.9, ARENA.PADDLE_RADIUS * 2.9),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.65 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // 1. Beveled Grounded Hover-Disc Platform (matches exact physics radius!)
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x202634, roughness: 0.28, metalness: 0.9 });
  const baseMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(ARENA.PADDLE_RADIUS * 0.9, ARENA.PADDLE_RADIUS * 1.02, 0.16, 28),
    baseMat,
  );
  baseMesh.position.y = 0.1;
  baseMesh.castShadow = !isLowPerf;
  baseMesh.receiveShadow = true;
  body.add(baseMesh);

  const deckPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(ARENA.PADDLE_RADIUS * 0.72, ARENA.PADDLE_RADIUS * 0.76, 0.05, 24),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65, metalness: 0.4 }),
  );
  deckPlate.position.y = 0.19;
  body.add(deckPlate);

  // 2. Glowing hover ring
  const ringMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    emissive: primaryHex,
    emissiveIntensity: 1.85,
    roughness: 0.2,
    metalness: 0.35,
  });
  const hoverRing = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA.PADDLE_RADIUS * 0.97, 0.055, 10, 32),
    ringMat,
  );
  hoverRing.rotation.x = Math.PI / 2;
  hoverRing.position.y = 0.19;
  body.add(hoverRing);

  // 3. Curved Front Energy Striker Shield with twin side stabilizers
  const bumperMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    emissive: primaryHex,
    emissiveIntensity: 1.05,
    roughness: 0.16,
    metalness: 0.78,
  });
  const bumper = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA.PADDLE_RADIUS * 0.93, 0.105, 12, 26, Math.PI * 0.8),
    bumperMat,
  );
  bumper.rotation.x = Math.PI / 2;
  bumper.rotation.z = forwardSign === -1 ? Math.PI * 0.1 : -Math.PI * 0.9;
  bumper.position.set(0, 0.34, forwardSign * 0.08);
  body.add(bumper);

  // 4. Sculpted Articulated Humanoid Athlete
  const athlete = new THREE.Group();
  athlete.position.y = 0.2;
  body.add(athlete);

  const pbr = getSharedPbrMaps(maxAnisotropy);
  const armorMat = isLowPerf
    ? new THREE.MeshStandardMaterial({
        color: armorHex,
        normalMap: pbr.armorNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: pbr.armorRough,
        roughness: skinId === 'valkyrie' ? 0.3 : 0.42,
        metalness: skinId === 'titan' ? 0.9 : 0.74,
      })
    : new THREE.MeshPhysicalMaterial({
        color: armorHex,
        normalMap: pbr.armorNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: pbr.armorRough,
        roughness: skinId === 'valkyrie' ? 0.34 : 0.48,
        metalness: skinId === 'titan' ? 0.92 : 0.72,
        clearcoat: 0.88,
        clearcoatRoughness: 0.16,
      });
  const undersuitMat = new THREE.MeshStandardMaterial({
    color: 0x0b1120,
    normalMap: pbr.armorNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.86,
    metalness: 0.12,
  });
  const trimMat = isLowPerf
    ? new THREE.MeshStandardMaterial({
        color: trimHex,
        roughness: 0.18,
        metalness: 0.92,
      })
    : new THREE.MeshPhysicalMaterial({
        color: trimHex,
        roughness: 0.18,
        metalness: 0.94,
        clearcoat: 0.7,
        clearcoatRoughness: 0.1,
      });
  const visorGlassMat = isLowPerf
    ? new THREE.MeshStandardMaterial({
        color: 0x050b18,
        emissive: primaryHex,
        emissiveIntensity: 0.45,
        roughness: 0.08,
        metalness: 0.88,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0x050b18,
        emissive: primaryHex,
        emissiveIntensity: 0.35,
        roughness: 0.06,
        metalness: 0.85,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
      });
  const coreMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    emissive: primaryHex,
    emissiveIntensity: 2.3,
    roughness: 0.1,
    metalness: 0.15,
  });

  // Sculpted Athletic Legs (thigh plates, armored knee guards, calf struts, thruster cleats!)
  for (const s of [-1, 1]) {
    const legGroup = new THREE.Group();
    legGroup.position.set(s * 0.23, 0.64, 0);
    athlete.add(legGroup);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.25, 8, 12), armorMat);
    thigh.position.set(0, -0.14, forwardSign * 0.03);
    thigh.rotation.x = forwardSign * -0.18;
    thigh.castShadow = !isLowPerf;
    legGroup.add(thigh);

    // Side thigh armor strap
    const thighGuard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.16), trimMat);
    thighGuard.position.set(s * 0.1, -0.14, forwardSign * 0.04);
    thighGuard.rotation.x = forwardSign * -0.18;
    legGroup.add(thighGuard);

    const knee = new THREE.Mesh(new THREE.OctahedronGeometry(0.102, 1), trimMat);
    knee.scale.set(0.92, 1.05, 1.12);
    knee.position.set(0, -0.32, forwardSign * 0.09);
    legGroup.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.25, 8, 12), undersuitMat);
    shin.position.set(0, -0.47, forwardSign * 0.02);
    shin.rotation.x = forwardSign * 0.24;
    legGroup.add(shin);

    const shinPlate = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.24, 0.055), armorMat);
    shinPlate.position.set(0, -0.47, forwardSign * 0.11);
    shinPlate.rotation.x = forwardSign * 0.24;
    legGroup.add(shinPlate);

    // Sculpted futuristic striker boot with glowing heel vent
    const bootUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.125, 0.14, 10), armorMat);
    bootUpper.scale.set(1.0, 0.9, 1.6);
    bootUpper.position.set(0, -0.6, forwardSign * 0.06);
    legGroup.add(bootUpper);

    const bootGlow = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.036, 0.34), coreMat);
    bootGlow.position.set(0, -0.665, forwardSign * 0.06);
    legGroup.add(bootGlow);
  }

  // Upper Torso Group (rotates dynamically on hits!)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.98, 0);
  torsoGroup.rotation.x = forwardSign * 0.16;
  athlete.add(torsoGroup);

  const torsoScale = skinId === 'titan' ? 1.16 : 1.0;
  const torso = new THREE.Mesh(SHARED_TORSO_GEO, undersuitMat);
  torso.scale.set(torsoScale, 1.0, torsoScale);
  torso.castShadow = !isLowPerf;
  torsoGroup.add(torso);

  // Beveled Extruded Front Breastplate (crisp metallic specular edges!)
  const chestPlate = new THREE.Mesh(SHARED_CHEST_GEO, armorMat);
  chestPlate.scale.set(torsoScale * 0.98, 0.96, 1.0);
  chestPlate.position.set(0, 0.14, forwardSign * 0.21 * torsoScale);
  chestPlate.castShadow = !isLowPerf;
  torsoGroup.add(chestPlate);

  // Metallic V-Collar & Glowing Reactor Core Housing
  const reactorRing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.025, 10, 20), trimMat);
  reactorRing.position.set(0, 0.16, forwardSign * 0.285 * torsoScale);
  torsoGroup.add(reactorRing);

  const reactor = new THREE.Mesh(new THREE.OctahedronGeometry(0.088, 1), coreMat);
  reactor.position.set(0, 0.16, forwardSign * 0.292 * torsoScale);
  torsoGroup.add(reactor);

  // Sculpted Utility Belt + Side Hip Tassets
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.245 * torsoScale, 0.255 * torsoScale, 0.095, 16), trimMat);
  belt.scale.set(1.06, 1, 0.72);
  belt.position.set(0, -0.22, 0);
  torsoGroup.add(belt);
  for (const s of [-1, 1]) {
    const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.26, 0.22), armorMat);
    tasset.position.set(s * 0.275 * torsoScale, -0.32, 0);
    tasset.rotation.z = s * 0.18;
    torsoGroup.add(tasset);
  }

  // Twin Turbine Jetpack Unit (machined thruster housings + glowing intake rings)
  const jetpackCore = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.4, 0.18), armorMat);
  jetpackCore.position.set(0, 0.14, -forwardSign * 0.24 * torsoScale);
  torsoGroup.add(jetpackCore);

  for (const s of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.42, 14), trimMat);
    pod.position.set(s * 0.2, 0.08, -forwardSign * 0.29 * torsoScale);
    pod.rotation.x = forwardSign * 0.2;
    torsoGroup.add(pod);

    const nozzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 14), coreMat);
    nozzleRing.rotation.x = Math.PI / 2 + forwardSign * 0.2;
    nozzleRing.position.set(s * 0.2, -0.12, -forwardSign * 0.33 * torsoScale);
    torsoGroup.add(nozzleRing);
  }

  // Multi-panel Flowing Cape / Battle Sash
  const cape = new THREE.Group();
  cape.position.set(0, 0.34, -forwardSign * 0.28 * torsoScale);
  torsoGroup.add(cape);
  const capeColor = skinId === 'samurai' ? 0xe11d48 : skinId === 'titan' ? 0xd97706 : primaryHex;
  const capeMat = new THREE.MeshPhysicalMaterial({
    color: capeColor,
    emissive: capeColor,
    emissiveIntensity: 0.22,
    roughness: 0.72,
    metalness: 0.1,
    sheen: isLowPerf ? 0 : 0.9,
    sheenColor: new THREE.Color(trimHex),
    side: THREE.DoubleSide,
  });
  const capeMain = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.84, 3, 5), capeMat);
  capeMain.position.set(0, -0.4, -forwardSign * 0.05);
  capeMain.rotation.x = -forwardSign * 0.22;
  cape.add(capeMain);
  for (const s of [-1, 1]) {
    const capeTrim = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.82), trimMat);
    capeTrim.position.set(s * 0.23, -0.4, -forwardSign * 0.052);
    capeTrim.rotation.x = -forwardSign * 0.22;
    cape.add(capeTrim);
  }

  // Double-Layered Curved Shoulder Pauldrons with Glowing Vents
  const shSize = skinId === 'titan' ? 0.3 : 0.22;
  for (const s of [-1, 1]) {
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(shSize, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.64),
      armorMat,
    );
    pauldron.scale.set(1.22, 0.9, 1.04);
    pauldron.position.set(s * (0.37 * torsoScale), 0.3, 0);
    pauldron.rotation.z = s * -0.42;
    pauldron.castShadow = !isLowPerf;
    torsoGroup.add(pauldron);

    const pTrim = new THREE.Mesh(new THREE.TorusGeometry(shSize * 0.94, 0.022, 8, 16, Math.PI * 1.15), trimMat);
    pTrim.position.set(s * (0.39 * torsoScale), 0.27, 0);
    pTrim.rotation.y = Math.PI / 2;
    pTrim.rotation.x = s * 0.3;
    torsoGroup.add(pTrim);

    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.14), coreMat);
    vent.position.set(s * (0.49 * torsoScale), 0.34, -forwardSign * 0.04);
    torsoGroup.add(vent);
  }

  // Articulated Arms (upper arm + machined elbow hinge + armored bracer + energy gauntlet)
  const arms = new THREE.Group();
  arms.position.set(0, 0.24, 0);
  torsoGroup.add(arms);
  for (const s of [-1, 1]) {
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.24, 8, 10), undersuitMat);
    upperArm.position.set(s * (0.38 * torsoScale), -0.1, forwardSign * 0.14);
    upperArm.rotation.x = forwardSign * 0.68;
    upperArm.rotation.z = s * -0.22;
    arms.add(upperArm);

    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.1, 10), trimMat);
    elbow.rotation.z = Math.PI / 2;
    elbow.position.set(s * (0.41 * torsoScale), -0.2, forwardSign * 0.28);
    arms.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.098, 0.25, 8, 12), armorMat);
    forearm.position.set(s * (0.35 * torsoScale), -0.22, forwardSign * 0.44);
    forearm.rotation.x = forwardSign * 1.4;
    forearm.rotation.y = s * forwardSign * -0.24;
    arms.add(forearm);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.018, 6, 14), coreMat);
    cuff.position.set(s * (0.32 * torsoScale), -0.225, forwardSign * 0.54);
    arms.add(cuff);

    const gauntlet = new THREE.Mesh(new THREE.DodecahedronGeometry(0.118, 1), trimMat);
    gauntlet.scale.set(1.0, 0.88, 1.24);
    gauntlet.position.set(s * (0.31 * torsoScale), -0.23, forwardSign * 0.62);
    arms.add(gauntlet);
  }

  // Aerodynamic Multi-Piece Helmet + Clearcoat Tinted Glass Visor + Inner HUD Eye Strip
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.248, 22, 18), armorMat);
  head.scale.set(0.96, 1.06, 1.15);
  head.position.set(0, 0.56, forwardSign * 0.03);
  head.castShadow = !isLowPerf;
  torsoGroup.add(head);

  const chinGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.13, 6), trimMat);
  chinGuard.scale.set(1.12, 0.9, 1.05);
  chinGuard.position.set(0, 0.44, forwardSign * 0.16);
  torsoGroup.add(chinGuard);

  // Curved tinted glass faceplate visor
  const visorGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.225, 18, 12, 0, Math.PI * 1.05, Math.PI * 0.28, Math.PI * 0.34),
    visorGlassMat,
  );
  visorGlass.rotation.y = forwardSign === -1 ? -Math.PI * 1.02 : -Math.PI * 0.02;
  visorGlass.position.set(0, 0.565, forwardSign * 0.09);
  torsoGroup.add(visorGlass);

  // Glowing inner HUD eyes behind the visor
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.024, 0.02), coreMat);
    eye.position.set(s * 0.075, 0.58, forwardSign * 0.285);
    eye.rotation.z = s * -0.14;
    torsoGroup.add(eye);
  }

  // Precision Ear Comms Antenna Nodes
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.085, 12), trimMat);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(s * 0.235, 0.56, forwardSign * 0.02);
    torsoGroup.add(ear);
    const earLight = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.092, 10), coreMat);
    earLight.rotation.z = Math.PI / 2;
    earLight.position.set(s * 0.238, 0.56, forwardSign * 0.02);
    torsoGroup.add(earLight);
  }

  // Skin-Specific Signature Sculpted Silhouettes!
  if (skinId === 'samurai' && team === 'p1') {
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.26, 20), armorMat);
    hat.position.set(0, 0.78, forwardSign * 0.02);
    torsoGroup.add(hat);
    const hatRim = new THREE.Mesh(new THREE.TorusGeometry(0.69, 0.024, 8, 28), trimMat);
    hatRim.rotation.x = Math.PI / 2;
    hatRim.position.set(0, 0.65, forwardSign * 0.02);
    torsoGroup.add(hatRim);
    const hornCrescent = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 8, 16, Math.PI), trimMat);
    hornCrescent.rotation.z = Math.PI;
    hornCrescent.position.set(0, 0.77, forwardSign * 0.24);
    torsoGroup.add(hornCrescent);
    for (const s of [-1, 1]) {
      const katana = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.25, 0.07), coreMat);
      katana.position.set(s * 0.2, 0.22, -forwardSign * 0.4);
      katana.rotation.z = s * 0.46;
      torsoGroup.add(katana);
    }
  } else if (skinId === 'valkyrie' && team === 'p1') {
    const wingMat = new THREE.MeshPhysicalMaterial({
      color: primaryHex,
      emissive: primaryHex,
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.85,
      roughness: 0.15,
      metalness: 0.6,
      side: THREE.DoubleSide,
    });
    for (const s of [-1, 1]) {
      for (let f = 0; f < 3; f++) {
        const wing = new THREE.Mesh(SHARED_WING_FIN_GEO, wingMat);
        wing.scale.set(1.0 - f * 0.16, 1.0 - f * 0.1, 1.0);
        wing.position.set(s * 0.22, 0.36 - f * 0.16, -forwardSign * (0.34 + f * 0.04));
        wing.rotation.y = s === -1 ? Math.PI - forwardSign * 0.45 : forwardSign * 0.45;
        wing.rotation.z = -0.18 + f * 0.1;
        torsoGroup.add(wing);
      }
    }
    const tiara = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), coreMat);
    tiara.position.set(0, 0.86, forwardSign * 0.09);
    torsoGroup.add(tiara);
  } else if (skinId === 'titan' && team === 'p1') {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.4, 0.042, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.96, forwardSign * 0.02);
    torsoGroup.add(halo);
    for (const s of [-1, 1]) {
      const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 0.62, 14), trimMat);
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(s * 0.5, 0.52, forwardSign * 0.02);
      torsoGroup.add(cannon);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.1, 12), coreMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(s * 0.5, 0.52, forwardSign * 0.35);
      torsoGroup.add(barrel);
    }
  } else {
    // Beveled aerodynamic fin crest for Striker / P2
    const crest = new THREE.Mesh(SHARED_CREST_GEO, trimMat);
    crest.position.set(0, 0.78, -forwardSign * 0.04);
    if (forwardSign === 1) crest.rotation.y = Math.PI;
    torsoGroup.add(crest);
  }

  // Twin Rear Vectored Thruster Cones
  const thrusterMat = new THREE.MeshBasicMaterial({
    color: primaryHex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const thrusterCones: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.68, 10), thrusterMat);
    cone.rotation.x = forwardSign === -1 ? Math.PI / 2 : -Math.PI / 2;
    cone.position.set(s * 0.34, 0.18, -forwardSign * (ARENA.PADDLE_RADIUS + 0.14));
    body.add(cone);
    thrusterCones.push(cone);
  }

  // Aiming laser guide (lights up when Fire / Super / Curve shot is armed!)
  const aimLaser = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, 7.5).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  aimLaser.position.set(0, 0.06, forwardSign * 4.2);
  aimLaser.visible = false;
  root.add(aimLaser);

  // Fire / Super Shot Halo
  const fireHalo = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA.PADDLE_RADIUS * 1.18, 0.06, 8, 32),
    new THREE.MeshBasicMaterial({
      color: 0xff6a1a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  fireHalo.rotation.x = Math.PI / 2;
  fireHalo.position.y = 0.34;
  fireHalo.visible = false;
  root.add(fireHalo);

  // Mega Shield indicator
  const megaScaleRing = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.PADDLE_RADIUS * 0.98, ARENA.PADDLE_RADIUS * 1.12, 32),
    new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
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
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.45,
      roughness: 0.1,
      flatShading: true,
      depthWrite: false,
    }),
  );
  iceMain.scale.set(1.0, 1.38, 1.0);
  iceMain.position.y = 0.95;
  iceCage.add(iceMain);
  iceCage.visible = false;
  root.add(iceCage);

  return {
    root,
    body,
    athlete,
    torsoGroup,
    arms,
    cape,
    coreMat,
    ringMat,
    bumperMat,
    thrusterMat,
    thrusterCones,
    iceCage,
    fireHalo,
    aimLaser,
    megaScaleRing,
    shadow,
  };
}

export function buildSolarBall(
  ballSkin: BallSkinId,
  maxAnisotropy: number,
  shadowTex: THREE.CanvasTexture,
  isLowPerf: boolean,
): BallVisual {
  const skin = SHOP_BALLS.find((b) => b.id === ballSkin) ?? SHOP_BALLS[0];
  const root = new THREE.Group();
  const coreTex = createBallCoreTexture(ballSkin, maxAnisotropy);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA.BALL_RADIUS * 3.1, ARENA.BALL_RADIUS * 3.1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.65 }),
  );
  shadow.position.y = 0.028;
  root.add(shadow);

  // Zero-cost radial colored light pool under the ball (visible on every phone!)
  const rarityGlowScale =
    skin.rarity === 'legendary' ? 5.6 : skin.rarity === 'epic' ? 5.0 : skin.rarity === 'rare' ? 4.5 : 4.0;
  const glowFloorMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    color: skin.emissiveHex,
    transparent: true,
    opacity: skin.rarity === 'legendary' ? 0.68 : skin.rarity === 'epic' ? 0.58 : 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glowFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA.BALL_RADIUS * rarityGlowScale, ARENA.BALL_RADIUS * rarityGlowScale).rotateX(-Math.PI / 2),
    glowFloorMat,
  );
  glowFloor.position.y = 0.032;
  root.add(glowFloor);

  const tracker = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.BALL_RADIUS * 0.94, ARENA.BALL_RADIUS * 1.24, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: skin.ringHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  tracker.position.y = 0.038;
  root.add(tracker);

  const pbr = getSharedPbrMaps(maxAnisotropy);
  const coreMat = new THREE.MeshStandardMaterial({
    map: coreTex,
    normalMap: pbr.ballNormal,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: pbr.ballRough,
    color: 0xffffff,
    emissive: skin.emissiveHex,
    emissiveMap: coreTex,
    emissiveIntensity: 1.75,
    roughness: 0.38,
    metalness: 0.25,
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(ARENA.BALL_RADIUS * 0.9, isLowPerf ? 20 : 28, isLowPerf ? 16 : 22), coreMat);
  core.position.y = ARENA.BALL_RADIUS + 0.06;
  core.castShadow = !isLowPerf;
  root.add(core);

  const shellMat = isLowPerf
    ? new THREE.MeshStandardMaterial({
        color: skin.ringHex,
        emissive: skin.emissiveHex,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.32,
        roughness: 0.1,
        metalness: 0.22,
        depthWrite: false,
      })
    : new THREE.MeshPhysicalMaterial({
        color: skin.ringHex,
        normalMap: pbr.ballNormal,
        normalScale: new THREE.Vector2(0.5, 0.5),
        emissive: skin.emissiveHex,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.32,
        roughness: 0.08,
        metalness: 0.15,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        depthWrite: false,
      });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(ARENA.BALL_RADIUS, isLowPerf ? 18 : 26, isLowPerf ? 14 : 20), shellMat as THREE.Material);
  shell.position.y = ARENA.BALL_RADIUS + 0.06;
  shell.renderOrder = 4;
  root.add(shell);

  // Radiant additive outer corona aura (console bloom effect with zero post-pass cost!)
  const auraMat = new THREE.MeshBasicMaterial({
    color: skin.emissiveHex,
    transparent: true,
    opacity: isLowPerf ? 0.22 : 0.25,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const aura = new THREE.Mesh(new THREE.SphereGeometry(ARENA.BALL_RADIUS * 1.65, 14, 12), auraMat);
  aura.position.y = ARENA.BALL_RADIUS + 0.06;
  root.add(aura);

  // Machined metallic gyroscopic championship rings
  const ringMat = new THREE.MeshBasicMaterial({
    color: skin.ringHex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(ARENA.BALL_RADIUS * 1.24, 0.038, 8, 28), ringMat);
  ringA.position.y = ARENA.BALL_RADIUS + 0.06;
  root.add(ringA);

  const ringB = new THREE.Mesh(new THREE.TorusGeometry(ARENA.BALL_RADIUS * 1.12, 0.028, 8, 24), ringMat);
  ringB.position.y = ARENA.BALL_RADIUS + 0.06;
  ringB.rotation.x = Math.PI / 2;
  root.add(ringB);

  const light = new THREE.PointLight(skin.emissiveHex, isLowPerf ? 0 : 8.5, isLowPerf ? 1 : 15, 1.35);
  light.visible = !isLowPerf;
  light.position.y = ARENA.BALL_RADIUS + 0.48;
  root.add(light);

  return { root, core, coreMat, shellMat: shellMat as THREE.MeshPhysicalMaterial, auraMat, glowFloorMat, ringA, ringB, light, shadow, tracker };
}

export function buildShieldWall(zPos: number): THREE.Group {
  const g = new THREE.Group();
  const hexTex = createHexShieldTexture();
  const barrier = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA.GOAL_WIDTH + 0.12, 1.5),
    new THREE.MeshBasicMaterial({
      map: hexTex,
      color: 0x10b981,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  barrier.position.y = 0.78;
  g.add(barrier);

  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x064e3b, emissive: 0x10b981, emissiveIntensity: 1.4, metalness: 0.8, roughness: 0.25 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.55, 8), pylonMat);
    p.position.set(s * (ARENA.GOAL_HALF_W + 0.05), 0.78, 0);
    g.add(p);
  }
  g.position.set(0, 0, zPos);
  g.visible = false;
  return g;
}

export function buildPowerUpMesh(type: PowerUpType): PowerUpVisual {
  const meta = POWERUP_META[type];
  const root = new THREE.Group();
  const crystal = new THREE.Mesh(
    type === 'slowmo'
      ? new THREE.TorusKnotGeometry(0.28, 0.08, 32, 6, 2, 3)
      : type === 'curve'
        ? new THREE.ConeGeometry(0.38, 0.72, 6)
        : new THREE.OctahedronGeometry(0.46, 0),
    new THREE.MeshStandardMaterial({
      color: meta.colorHex,
      emissive: meta.colorHex,
      emissiveIntensity: 1.6,
      roughness: 0.14,
      metalness: 0.4,
      flatShading: true,
    }),
  );
  crystal.position.y = 0.85;
  root.add(crystal);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.04, 8, 28),
    new THREE.MeshBasicMaterial({
      color: meta.colorHex,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  ring.position.y = 0.85;
  root.add(ring);

  const beacon = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.74, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: meta.colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  beacon.position.y = 0.03;
  root.add(beacon);

  const light = new THREE.PointLight(meta.colorHex, 0, 1, 1.8);
  light.visible = false;
  root.add(light);

  return { root, crystal, ring, beacon, light };
}

export function makeSharedShadowTexture(): THREE.CanvasTexture {
  return createContactShadowTexture();
}
