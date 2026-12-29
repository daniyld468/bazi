import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BallVisual,
  buildEnvironment,
  buildPowerUpMesh,
  buildShieldWall,
  buildSolarBall,
  buildStadium,
  buildStriker,
  makeSharedShadowTexture,
  PowerUpVisual,
  StadiumVisual,
  StrikerVisual,
} from './models';
import { SolarSoundEngine } from './soundEngine';
import {
  ActivePowerUpBanner,
  ARENA,
  ArenaId,
  BallSkinId,
  BATTLE_PASS_TIERS,
  CameraPreset,
  countUnclaimedMissions,
  DAILY_REWARDS,
  Difficulty,
  GameMode,
  GamePhase,
  GameSnapshot,
  getLevelInfo,
  getTodayKey,
  GoalFxId,
  loadSavedStats,
  LOOT_CRATE_COST,
  MissionId,
  MISSIONS,
  persistSavedStats,
  POWERUP_META,
  PowerUpType,
  SavedStats,
  SHOP_ARENAS,
  SHOP_BALLS,
  SHOP_GOAL_FX,
  SHOP_SKINS,
  SHOP_TRAILS,
  SHOP_UPGRADES,
  ShopFocus,
  StrikerSkinId,
  TrailId,
  UpgradeId,
  WHEEL_SLICES,
} from './types';
import {
  AccountUser,
  ArenaNetClient,
  LeaderboardSubmitPayload,
  MatchCosmetics,
  NetRole,
  NetStatePacket,
  submitLeaderboardScore,
} from './netClient';

const TRAIL_SEGMENTS = 14;

interface BallEntity {
  id: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  spin: number;
  fire: boolean;
  lastHitter: 'p1' | 'p2' | null;
  stuckTimer: number;
  visual: BallVisual;
  trailHistory: Float32Array;
  trailMesh: THREE.Mesh;
  trailGeo: THREE.BufferGeometry;
  trailMat: THREE.MeshBasicMaterial;
}

interface StrikerState {
  team: 'p1' | 'p2';
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  radius: number;
  dashTimer: number;
  dashCooldown: number;
  dashDir: THREE.Vector2;
  frozenTimer: number;
  megaTimer: number;
  wallTimer: number;
  speedTimer: number;
  curveTimer: number;
  superCharge: number;
  superActive: boolean;
  fireReady: boolean;
  hitFlash: number;
  swingTimer: number;
  visual: StrikerVisual;
}

interface Shockwave {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  duration: number;
  maxScale: number;
}

interface PowerUpEntity {
  id: number;
  type: PowerUpType;
  pos: THREE.Vector3;
  age: number;
  visual: PowerUpVisual;
}

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

const MAX_PARTICLES = 260;

// Reusable module-scope math helpers (zero GC in render loop)
const _targetCamPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _pitchPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _intersectPt = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _mat4 = new THREE.Matrix4();
const _headMat4 = new THREE.Matrix4();

export class SolarStrikerEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: GameSnapshot) => void;
  private sound: SolarSoundEngine;

  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private useLowPerfVisuals: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private maxAnisotropy: number;
  private frameCounter = 0;
  private slowFrameAvgMs = 16;
  private slowFrameStreak = 0;
  private perfTierDown = false;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private backLight!: THREE.DirectionalLight;

  private envTarget: THREE.WebGLRenderTarget;
  private envGroup: THREE.Group;
  private envLavaMat: THREE.MeshBasicMaterial | null = null;
  private envDispose: () => void;
  private stadium: StadiumVisual;
  private shadowTex: THREE.CanvasTexture;

  private p1: StrikerState;
  private p2: StrikerState;
  private balls: BallEntity[] = [];
  private nextBallId = 1;
  private powerUps: PowerUpEntity[] = [];
  private nextPowerUpId = 1;
  private powerUpSpawnTimer = 5.5;

  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private particleCursor = 0;
  private shockwaves: Shockwave[] = [];
  private p1WallMesh!: THREE.Group;
  private p2WallMesh!: THREE.Group;

  // Game state
  private phase: GamePhase = 'menu';
  private mode: GameMode = '1p';
  private difficulty: Difficulty = 'pro';
  private cameraPreset: CameraPreset = 'broadcast';
  private shopFocus: ShopFocus = 'none';
  private targetScore = 5;
  private p1Score = 0;
  private p2Score = 0;
  private survivalLives = 3;
  private survivalHits = 0;
  private cupRound = 0;
  private cupCompleted = false;
  private slowMoTimer = 0;
  private timeRemaining: number = ARENA.MATCH_SECONDS;
  private isOvertime = false;
  private countdownTimer = 0;
  private lastCountdownInt = 4;
  private goalPauseTimer = 0;
  private goalLocked = false;
  private scoredBall: BallEntity | null = null;
  private lastScorer: 'p1' | 'p2' | null = null;
  private winner: 'p1' | 'p2' | 'draw' | null = null;
  private rallyCount = 0;
  private matchFastestKmh = 0;
  private lastMatchCoins = 0;
  private lastMatchXp = 0;
  private lastMatchMmrDelta = 0;
  private comboBonusCoins = 0;
  private goalCallout: string | null = null;
  private newRecord = false;
  private banner: ActivePowerUpBanner | null = null;
  private bannerTimer = 0;
  private bannerId = 1;
  private stats: SavedStats;
  private lastPostClangTime = 0;

  // Real-time online / hotspot multiplayer
  private netClient: ArenaNetClient | null = null;
  private onlineRole: NetRole | null = null;
  private onlineOpponentName = '';
  private onlineOpponentSkin: StrikerSkinId = 'striker';
  private onlineMatchBall: BallSkinId | null = null;
  private onlineMatchTrail: TrailId | null = null;
  private onlineMatchGoalFx: GoalFxId | null = null;
  private onlinePingMs = 0;
  private onlineEmote: { id: number; role: NetRole; text: string } | null = null;
  private onlineEmoteTimer = 0;
  private onlineEmoteSeq = 1;
  private onlineInputAccum = 0;
  private onlineTargetX = 0;
  private onlineTargetZ = ARENA.HALF_L - 2.6;
  private pendingNetDash = false;
  private pendingNetSuper = false;

  // Live 3D Shop Try-On Preview overrides (allows previewing locked items in 3D!)
  private previewArena: ArenaId | null = null;
  private previewSkin: StrikerSkinId | null = null;
  private previewBall: BallSkinId | null = null;
  private previewTrail: TrailId | null = null;
  private previewGoalFx: GoalFxId | null = null;

  // Interactive 3D Shop turntable drag
  private shopOrbitOffset = 0;
  private shopDragging = false;
  private shopDragLastX = 0;

  // Juice / Camera dynamics
  private hitStopTimer = 0;
  private shakeIntensity = 0;
  private crowdExcitement = 0.22;
  private cornerFlash = [0, 0, 0, 0];
  private p1GoalFlash = 0;
  private p2GoalFlash = 0;
  private camCurrentPos = new THREE.Vector3(0, 14.5, 22);
  private camCurrentLook = new THREE.Vector3(0, 0.2, 0);
  private currentFov = 46;
  private trailTimer = 0;
  private elapsed = 0;
  private lastSnapTime = 0;

  // Input state
  private keys = new Set<string>();
  private pointerTargets = new Map<number, { team: 'p1' | 'p2'; x: number; z: number }>();
  private usingPointerP1 = false;
  private lastPointerMoveP1 = 0;
  private lastTouchDownMs = 0;

  // Loop management
  private frameId = 0;
  private lastFrameTime = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private contextLost = false;

  constructor(container: HTMLElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.sound = new SolarSoundEngine();
    this.stats = loadSavedStats();

    this.isMobile =
      typeof window !== 'undefined' &&
      (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        window.matchMedia?.('(pointer: coarse)').matches ||
        Math.min(window.innerWidth, window.innerHeight) < 768);

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    this.useLowPerfVisuals = this.isSoftwareGl || this.isMobile;

    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.useLowPerfVisuals,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    const targetDpr = this.isSoftwareGl
      ? 1
      : this.isMobile
        ? Math.min(window.devicePixelRatio || 1, 1.15)
        : Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = this.isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = Math.min(this.renderer.capabilities.getMaxAnisotropy(), this.isMobile ? 4 : 8);

    const activeArena = SHOP_ARENAS.find((a) => a.id === this.stats.equippedArena) ?? SHOP_ARENAS[0];
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(activeArena.bgHex);
    this.scene.fog = new THREE.FogExp2(activeArena.fogHex, 0.0082);

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 260);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);

    // Studio environment map for crisp metallic reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();

    // Balanced 3-point warm/cool lighting rig (dynamically re-tinted per arena!)
    const hemi = new THREE.HemisphereLight(
      activeArena.hemiSkyHex,
      activeArena.hemiGroundHex,
      this.isMobile ? 1.1 : 0.95,
    );
    this.hemiLight = hemi;
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(activeArena.keyLightHex, this.isMobile ? 2.45 : 2.35);
    keyLight.position.set(14, 24, 14);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      const shSize = this.isMobile ? 512 : 1024;
      keyLight.shadow.mapSize.set(shSize, shSize);
      keyLight.shadow.camera.left = -16;
      keyLight.shadow.camera.right = 16;
      keyLight.shadow.camera.top = 20;
      keyLight.shadow.camera.bottom = -20;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 65;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.03;
    }
    this.keyLight = keyLight;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(activeArena.rimLightHex, 0.95);
    rimLight.position.set(-16, 12, 18);
    this.rimLight = rimLight;
    this.scene.add(rimLight);

    const sunsetBack = new THREE.DirectionalLight(activeArena.backLightHex, 1.1);
    sunsetBack.position.set(0, 8, -28);
    this.backLight = sunsetBack;
    this.scene.add(sunsetBack);

    this.shadowTex = makeSharedShadowTexture();

    // Build initial Arena Environment & Stadium
    const envBuilt = buildEnvironment(this.stats.equippedArena, this.maxAnisotropy);
    this.envGroup = envBuilt.root;
    this.envLavaMat = envBuilt.lavaMat;
    this.envDispose = envBuilt.dispose;
    this.scene.add(this.envGroup);

    this.stadium = buildStadium(this.stats.equippedArena, this.maxAnisotropy, this.useLowPerfVisuals);
    this.scene.add(this.stadium.root);

    // Build Humanoid Strikers
    this.p1 = this.createStrikerState('p1', ARENA.HALF_L - 2.6, this.stats.equippedSkin, activeArena.p1Accent);
    this.p2 = this.createStrikerState('p2', -ARENA.HALF_L + 2.6, 'striker', activeArena.p2Accent);

    // Instanced Spark/Ember Particle Pool
    const pGeo = new THREE.OctahedronGeometry(0.14, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.particleMesh);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        size: 0,
        color: new THREE.Color(0xffaa33),
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    // Pooled 3D Shockwave Rings for juicy zero-lag impacts
    const swGeo = new THREE.RingGeometry(0.45, 0.72, 28);
    swGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(swGeo, mat);
      mesh.visible = false;
      mesh.position.y = 0.09;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, mat, active: false, age: 0, duration: 0.45, maxScale: 4 });
    }

    // Hexagonal Energy Shield Barrier meshes (visible when 'wall' power-up is active)
    this.p1WallMesh = buildShieldWall(ARENA.HALF_L - 0.16);
    this.p2WallMesh = buildShieldWall(-ARENA.HALF_L + 0.16);
    this.scene.add(this.p1WallMesh, this.p2WallMesh);

    this.spawnBall(0, 0, (Math.random() > 0.5 ? 1 : -1) * 4.5, -13.5, false);

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Ignore shader compile quirks.
      }
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastFrameTime = performance.now();
    this.emitSnapshot(true);
    this.scheduleNextFrame();
  }

  private createStrikerState(
    team: 'p1' | 'p2',
    z: number,
    skinId: StrikerSkinId,
    teamHex: number,
  ): StrikerState {
    const visual = buildStriker(
      team,
      skinId,
      teamHex,
      this.shadowTex,
      this.useLowPerfVisuals,
      this.maxAnisotropy,
    );
    visual.root.position.set(0, 0, z);
    this.scene.add(visual.root);
    return {
      team,
      pos: new THREE.Vector3(0, 0, z),
      prevPos: new THREE.Vector3(0, 0, z),
      vel: new THREE.Vector3(),
      radius: ARENA.PADDLE_RADIUS,
      dashTimer: 0,
      dashCooldown: 0,
      dashDir: new THREE.Vector2(0, team === 'p1' ? -1 : 1),
      frozenTimer: 0,
      megaTimer: 0,
      wallTimer: 0,
      speedTimer: 0,
      curveTimer: 0,
      superCharge: 0,
      superActive: false,
      fireReady: false,
      hitFlash: 0,
      swingTimer: 0,
      visual,
    };
  }

  private rebuildArenaVisuals(arenaId: ArenaId): void {
    const arena = SHOP_ARENAS.find((a) => a.id === arenaId) ?? SHOP_ARENAS[0];
    this.scene.remove(this.envGroup);
    this.envDispose();
    this.scene.remove(this.stadium.root);

    this.scene.background = new THREE.Color(arena.bgHex);
    this.scene.fog = new THREE.FogExp2(arena.fogHex, 0.0082);

    // Re-tint 3-point lighting rig to match the selected arena!
    this.hemiLight.color.setHex(arena.hemiSkyHex);
    this.hemiLight.groundColor.setHex(arena.hemiGroundHex);
    this.keyLight.color.setHex(arena.keyLightHex);
    this.rimLight.color.setHex(arena.rimLightHex);
    this.backLight.color.setHex(arena.backLightHex);

    const envBuilt = buildEnvironment(arenaId, this.maxAnisotropy);
    this.envGroup = envBuilt.root;
    this.envLavaMat = envBuilt.lavaMat;
    this.envDispose = envBuilt.dispose;
    this.scene.add(this.envGroup);

    this.stadium = buildStadium(arenaId, this.maxAnisotropy, this.useLowPerfVisuals);
    this.scene.add(this.stadium.root);

    this.rebuildStrikers();
  }

  private getActiveArenaId(): ArenaId {
    return this.previewArena ?? this.stats.equippedArena;
  }

  private getActiveSkinId(): StrikerSkinId {
    return this.previewSkin ?? this.stats.equippedSkin;
  }

  private getActiveBallId(): BallSkinId {
    if (this.mode === 'online' && this.onlineMatchBall) return this.onlineMatchBall;
    return this.previewBall ?? this.stats.equippedBall;
  }

  private getActiveTrailId(): TrailId {
    if (this.mode === 'online' && this.onlineMatchTrail) return this.onlineMatchTrail;
    return this.previewTrail ?? this.stats.equippedTrail;
  }

  private getActiveGoalFxId(): GoalFxId {
    if (this.mode === 'online' && this.onlineMatchGoalFx) return this.onlineMatchGoalFx;
    return this.previewGoalFx ?? this.stats.equippedGoalFx;
  }

  private rebuildStrikers(): void {
    const arenaId = this.getActiveArenaId();
    const arena = SHOP_ARENAS.find((a) => a.id === arenaId) ?? SHOP_ARENAS[0];
    const p1Pos = this.p1.pos.clone();
    const p2Pos = this.p2.pos.clone();
    this.scene.remove(this.p1.visual.root);
    this.scene.remove(this.p2.visual.root);

    // Fix: in online mode BOTH host (p1) and guest (p2) see their own exact skin AND opponent's exact skin!
    const p1Skin: StrikerSkinId =
      this.mode === 'online'
        ? this.onlineRole === 'p1'
          ? this.stats.equippedSkin
          : this.onlineOpponentSkin
        : this.getActiveSkinId();
    const p2Skin: StrikerSkinId =
      this.mode === 'online'
        ? this.onlineRole === 'p2'
          ? this.stats.equippedSkin
          : this.onlineOpponentSkin
        : 'striker';

    this.p1.visual = buildStriker(
      'p1',
      p1Skin,
      arena.p1Accent,
      this.shadowTex,
      this.useLowPerfVisuals,
      this.maxAnisotropy,
    );
    this.p1.visual.root.position.copy(p1Pos);
    this.scene.add(this.p1.visual.root);

    this.p2.visual = buildStriker(
      'p2',
      p2Skin,
      arena.p2Accent,
      this.shadowTex,
      this.useLowPerfVisuals,
      this.maxAnisotropy,
    );
    this.p2.visual.root.position.copy(p2Pos);
    this.scene.add(this.p2.visual.root);
  }

  private rebuildBallsVisuals(): void {
    const activeBallId = this.getActiveBallId();
    const skin = SHOP_BALLS.find((bs) => bs.id === activeBallId) ?? SHOP_BALLS[0];
    for (const b of this.balls) {
      this.scene.remove(b.visual.root);
      b.visual = buildSolarBall(activeBallId, this.maxAnisotropy, this.shadowTex, this.useLowPerfVisuals);
      b.visual.root.position.set(b.pos.x, 0, b.pos.z);
      b.trailMat.color.setHex(skin.emissiveHex);
      this.scene.add(b.visual.root);
    }
  }

  private spawnBall(x: number, z: number, vx: number, vz: number, fire: boolean): BallEntity {
    const activeBallId = this.getActiveBallId();
    const skin = SHOP_BALLS.find((bs) => bs.id === activeBallId) ?? SHOP_BALLS[0];
    const visual = buildSolarBall(activeBallId, this.maxAnisotropy, this.shadowTex, this.useLowPerfVisuals);
    visual.root.position.set(x, 0, z);
    this.scene.add(visual.root);

    // Dynamic 3D comet velocity ribbon trail (zero GC in loop!)
    const trailHistory = new Float32Array(TRAIL_SEGMENTS * 2);
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      trailHistory[i * 2] = x;
      trailHistory[i * 2 + 1] = z;
    }
    const vertPositions = new Float32Array(TRAIL_SEGMENTS * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < TRAIL_SEGMENTS - 1; i++) {
      const a = i * 2;
      const bIdx = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, bIdx, c, bIdx, d, c);
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(vertPositions, 3));
    trailGeo.setIndex(indices);
    const trailMat = new THREE.MeshBasicMaterial({
      color: skin.emissiveHex,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trailMesh = new THREE.Mesh(trailGeo, trailMat);
    trailMesh.frustumCulled = false;
    this.scene.add(trailMesh);

    const ball: BallEntity = {
      id: this.nextBallId++,
      pos: new THREE.Vector3(x, 0, z),
      vel: new THREE.Vector3(vx, 0, vz),
      spin: 0,
      fire,
      lastHitter: null,
      stuckTimer: 0,
      visual,
      trailHistory,
      trailMesh,
      trailGeo,
      trailMat,
    };
    this.balls.push(ball);
    return ball;
  }

  private clearBalls(): void {
    for (const b of this.balls) {
      this.scene.remove(b.visual.root);
      this.scene.remove(b.trailMesh);
      b.trailGeo.dispose();
      b.trailMat.dispose();
    }
    this.balls = [];
  }

  private clearPowerUps(): void {
    for (const p of this.powerUps) {
      this.scene.remove(p.visual.root);
    }
    this.powerUps = [];
  }

  private spawnPowerUp(): void {
    if (this.powerUps.length >= 2) return;
    const pool: PowerUpType[] =
      this.balls.length >= 2
        ? ['fire', 'ice', 'mega', 'lightning', 'wall', 'slowmo', 'curve']
        : ['fire', 'ice', 'mega', 'multiball', 'lightning', 'wall', 'slowmo', 'curve'];
    const type = pool[Math.floor(Math.random() * pool.length)];
    const x = (Math.random() - 0.5) * (ARENA.WIDTH - 4.2);
    const z = (Math.random() - 0.5) * 8.5;
    const visual = buildPowerUpMesh(type);
    visual.root.position.set(x, 0, z);
    this.scene.add(visual.root);
    this.powerUps.push({
      id: this.nextPowerUpId++,
      type,
      pos: new THREE.Vector3(x, 0, z),
      age: 0,
      visual,
    });
    this.spawnShockwave(x, z, POWERUP_META[type].colorHex, 2.2, 0.4);
    this.burstParticles(x, 0.8, z, POWERUP_META[type].colorHex, 12, 5.5);
  }

  private spawnShockwave(x: number, z: number, hex: number, maxScale = 4.5, duration = 0.42): void {
    const sw = this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    if (!sw) return;
    sw.active = true;
    sw.age = 0;
    sw.duration = duration;
    sw.maxScale = maxScale;
    sw.mat.color.setHex(hex);
    sw.mat.opacity = 0.9;
    sw.mesh.position.set(x, 0.1, z);
    sw.mesh.scale.set(0.4, 0.4, 1);
    sw.mesh.visible = true;
  }

  private burstParticles(
    x: number,
    y: number,
    z: number,
    hex: number,
    count: number,
    speed: number,
    upBias = 2.6,
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.pos.set(x, y, z);
      const a = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      p.vel.set(Math.cos(a) * spd, (Math.random() * 0.85 + 0.15) * upBias, Math.sin(a) * spd);
      p.maxLife = 0.28 + Math.random() * 0.42;
      p.life = p.maxLife;
      p.size = 0.48 + Math.random() * 0.9;
      p.color.setHex(hex);
    }
  }

  // ---- Shop Actions ----

  public buyOrEquipArena(id: ArenaId, overridePrice?: number): boolean {
    this.sound.unlock();
    const item = SHOP_ARENAS.find((a) => a.id === id);
    if (!item) return false;
    this.previewArena = null;
    if (this.stats.unlockedArenas.includes(id)) {
      this.sound.playClick();
      this.stats.equippedArena = id;
      persistSavedStats(this.stats);
      this.rebuildArenaVisuals(id);
      this.emitSnapshot(true);
      return true;
    }
    const price = overridePrice ?? item.price;
    if (this.stats.coins < price) return false;
    this.stats.coins -= price;
    this.stats.unlockedArenas.push(id);
    this.stats.equippedArena = id;
    persistSavedStats(this.stats);
    this.sound.playCoin();
    this.rebuildArenaVisuals(id);
    this.emitSnapshot(true);
    return true;
  }

  public buyOrEquipSkin(id: StrikerSkinId, overridePrice?: number): boolean {
    this.sound.unlock();
    const item = SHOP_SKINS.find((s) => s.id === id);
    if (!item) return false;
    this.previewSkin = null;
    if (this.stats.unlockedSkins.includes(id)) {
      this.sound.playClick();
      this.stats.equippedSkin = id;
      persistSavedStats(this.stats);
      this.rebuildStrikers();
      this.emitSnapshot(true);
      return true;
    }
    const price = overridePrice ?? item.price;
    if (this.stats.coins < price) return false;
    this.stats.coins -= price;
    this.stats.unlockedSkins.push(id);
    this.stats.equippedSkin = id;
    persistSavedStats(this.stats);
    this.sound.playCoin();
    this.rebuildStrikers();
    this.emitSnapshot(true);
    return true;
  }

  public buyOrEquipBall(id: BallSkinId, overridePrice?: number): boolean {
    this.sound.unlock();
    const item = SHOP_BALLS.find((b) => b.id === id);
    if (!item) return false;
    this.previewBall = null;
    if (this.stats.unlockedBalls.includes(id)) {
      this.sound.playClick();
      this.stats.equippedBall = id;
      persistSavedStats(this.stats);
      this.rebuildBallsVisuals();
      this.emitSnapshot(true);
      return true;
    }
    const price = overridePrice ?? item.price;
    if (this.stats.coins < price) return false;
    this.stats.coins -= price;
    this.stats.unlockedBalls.push(id);
    this.stats.equippedBall = id;
    persistSavedStats(this.stats);
    this.sound.playCoin();
    this.rebuildBallsVisuals();
    this.emitSnapshot(true);
    return true;
  }

  public buyUpgrade(id: UpgradeId): boolean {
    this.sound.unlock();
    const item = SHOP_UPGRADES.find((u) => u.id === id);
    if (!item) return false;
    const curLv = this.stats.upgrades[id] || 1;
    if (curLv >= item.maxLevel) return false;
    const price = item.basePrice + (curLv - 1) * item.stepPrice;
    if (this.stats.coins < price) return false;
    this.stats.coins -= price;
    this.stats.upgrades[id] = curLv + 1;
    persistSavedStats(this.stats);
    this.sound.playCoin();
    this.emitSnapshot(true);
    return true;
  }

  public buyOrEquipTrail(id: TrailId, overridePrice?: number): boolean {
    this.sound.unlock();
    const item = SHOP_TRAILS.find((t) => t.id === id);
    if (!item) return false;
    this.previewTrail = null;
    if (this.stats.unlockedTrails.includes(id)) {
      this.sound.playClick();
      this.stats.equippedTrail = id;
      persistSavedStats(this.stats);
      this.emitSnapshot(true);
      return true;
    }
    const price = overridePrice ?? item.price;
    if (this.stats.coins < price) return false;
    this.stats.coins -= price;
    this.stats.unlockedTrails.push(id);
    this.stats.equippedTrail = id;
    persistSavedStats(this.stats);
    this.sound.playCoin();
    this.emitSnapshot(true);
    return true;
  }

  public buyOrEquipGoalFx(id: GoalFxId, overridePrice?: number): boolean {
    this.sound.unlock();
    const item = SHOP_GOAL_FX.find((g) => g.id === id);
    if (!item) return false;
    this.previewGoalFx = null;
    if (this.stats.unlockedGoalFx.includes(id)) {
      this.sound.playClick();
      this.stats.equippedGoalFx = id;
      persistSavedStats(this.stats);
      this.emitSnapshot(true);
      return true;
    }
    const price = overridePrice ?? item.price;
    if (this.stats.coins < price) return false;
    this.stats.coins -= price;
    this.stats.unlockedGoalFx.push(id);
    this.stats.equippedGoalFx = id;
    persistSavedStats(this.stats);
    this.sound.playCoin();
    this.spawnGoalFireworks(0, 0, id);
    this.emitSnapshot(true);
    return true;
  }

  public setPlayerName(name: string): void {
    const clean = name.trim().slice(0, 18);
    if (!clean) return;
    this.stats.playerName = clean;
    persistSavedStats(this.stats);
    this.emitSnapshot(true);
  }

  public applyAccountUser(user: AccountUser): void {
    this.stats.playerId = user.playerId;
    this.stats.playerName = user.displayName;
    this.stats.coins = user.coins;
    this.stats.xp = user.xp;
    this.stats.mmr = user.mmr;
    this.stats.wins = user.wins;
    this.stats.losses = user.losses;
    this.stats.bestStreak = Math.max(this.stats.bestStreak, user.bestStreak);
    this.stats.bestSurvivalRally = Math.max(this.stats.bestSurvivalRally, user.bestSurvivalRally);
    this.stats.fastestShotKmh = Math.max(this.stats.fastestShotKmh, user.fastestShotKmh);
    this.stats.totalGoals = Math.max(this.stats.totalGoals, user.totalGoals);
    this.stats.cupsWon = Math.max(this.stats.cupsWon, user.cupsWon);
    if (Array.isArray(user.unlockedArenas) && user.unlockedArenas.length) {
      this.stats.unlockedArenas = user.unlockedArenas as ArenaId[];
    }
    if (Array.isArray(user.unlockedSkins) && user.unlockedSkins.length) {
      this.stats.unlockedSkins = user.unlockedSkins as StrikerSkinId[];
    }
    if (Array.isArray(user.unlockedBalls) && user.unlockedBalls.length) {
      this.stats.unlockedBalls = user.unlockedBalls as BallSkinId[];
    }
    if (Array.isArray(user.unlockedTrails) && user.unlockedTrails.length) {
      this.stats.unlockedTrails = user.unlockedTrails as TrailId[];
    }
    if (Array.isArray(user.unlockedGoalFx) && user.unlockedGoalFx.length) {
      this.stats.unlockedGoalFx = user.unlockedGoalFx as GoalFxId[];
    }
    if (user.upgrades) {
      this.stats.upgrades = { ...user.upgrades };
    }
    const prevArena = this.stats.equippedArena;
    const prevSkin = this.stats.equippedSkin;
    this.stats.equippedArena = (user.equippedArena as ArenaId) || 'desert';
    this.stats.equippedSkin = (user.equippedSkin as StrikerSkinId) || 'striker';
    this.stats.equippedBall = (user.equippedBall as BallSkinId) || 'solar';
    this.stats.equippedTrail = (user.equippedTrail as TrailId) || 'solar';
    this.stats.equippedGoalFx = (user.equippedGoalFx as GoalFxId) || 'volcano';
    persistSavedStats(this.stats);
    if (this.stats.equippedArena !== prevArena) this.rebuildArenaVisuals(this.stats.equippedArena);
    else if (this.stats.equippedSkin !== prevSkin) this.rebuildStrikers();
    this.rebuildBallsVisuals();
    this.emitSnapshot(true);
  }

  public claimDailyReward(): { coins: number; xp: number; day: number } | null {
    this.sound.unlock();
    const today = getTodayKey();
    if (this.stats.lastDailyClaim === today) return null;
    const nextStreak = (this.stats.dailyStreak % 7) + 1;
    const reward = DAILY_REWARDS[nextStreak - 1];
    this.stats.dailyStreak = nextStreak;
    this.stats.lastDailyClaim = today;
    this.stats.coins += reward.coins;
    this.stats.xp += reward.xp;
    persistSavedStats(this.stats);
    this.sound.playCupFanfare();
    this.spawnGoalFireworks(0, 0, 'goldnova');
    this.emitSnapshot(true);
    return { coins: reward.coins, xp: reward.xp, day: nextStreak };
  }

  public spinWheel(paid = false): { sliceIndex: number; coins: number; xp: number; label: string } | null {
    this.sound.unlock();
    const today = getTodayKey();
    const isFree = this.stats.lastFreeSpinDay !== today;
    if (!isFree) {
      if (!paid || this.stats.coins < 75) return null;
      this.stats.coins -= 75;
    } else {
      this.stats.lastFreeSpinDay = today;
    }
    const idx = Math.floor(Math.random() * WHEEL_SLICES.length);
    const slice = WHEEL_SLICES[idx];
    this.stats.coins += slice.coins;
    this.stats.xp += slice.xp;
    persistSavedStats(this.stats);
    this.emitSnapshot(true);
    return { sliceIndex: idx, coins: slice.coins, xp: slice.xp, label: slice.label };
  }

  public spinShowcase(deltaRad: number): void {
    this.shopOrbitOffset += deltaRad;
  }

  public setShopPreview(preview: {
    arena?: ArenaId | null;
    skin?: StrikerSkinId | null;
    ball?: BallSkinId | null;
    trail?: TrailId | null;
    goalFx?: GoalFxId | null;
  }): void {
    let arenaChanged = false;
    let skinChanged = false;
    let ballChanged = false;
    if (preview.arena !== undefined && preview.arena !== this.previewArena) {
      this.previewArena = preview.arena;
      arenaChanged = true;
    }
    if (preview.skin !== undefined && preview.skin !== this.previewSkin) {
      this.previewSkin = preview.skin;
      skinChanged = true;
    }
    if (preview.ball !== undefined && preview.ball !== this.previewBall) {
      this.previewBall = preview.ball;
      ballChanged = true;
    }
    if (preview.trail !== undefined) {
      this.previewTrail = preview.trail;
    }
    if (preview.goalFx !== undefined) {
      this.previewGoalFx = preview.goalFx;
    }
    if (arenaChanged) {
      this.rebuildArenaVisuals(this.getActiveArenaId());
    } else if (skinChanged) {
      this.rebuildStrikers();
    }
    if (ballChanged) {
      this.rebuildBallsVisuals();
    }
  }

  public clearShopPreview(): void {
    const hadArena = this.previewArena !== null;
    const hadSkin = this.previewSkin !== null;
    const hadBall = this.previewBall !== null;
    this.previewArena = null;
    this.previewSkin = null;
    this.previewBall = null;
    this.previewTrail = null;
    this.previewGoalFx = null;
    if (hadArena) {
      this.rebuildArenaVisuals(this.stats.equippedArena);
    } else if (hadSkin) {
      this.rebuildStrikers();
    }
    if (hadBall) {
      this.rebuildBallsVisuals();
    }
  }

  public previewShowroomFx(overrideGoalFx?: GoalFxId, overrideTrail?: TrailId): void {
    this.sound.unlock();
    const target = this.shopFocus === 'skin' ? this.p1.pos : this.balls[0]?.pos;
    const x = target ? target.x : 0;
    const z = target ? target.z : 0;
    const trailId = overrideTrail ?? this.getActiveTrailId();
    const goalFxId = overrideGoalFx ?? this.getActiveGoalFxId();
    const trailSkin = SHOP_TRAILS.find((t) => t.id === trailId) ?? SHOP_TRAILS[0];
    this.sound.playSuperShot();
    this.spawnGoalFireworks(x, z, goalFxId);
    this.spawnShockwave(x, z, trailSkin.fireHex, 5.2, 0.52);
    this.burstParticles(x, 0.9, z, trailSkin.normalHex, 28, 10.5, 4.6);
  }

  public openLootCrate(paid: boolean): {
    category: 'skin' | 'ball' | 'arena' | 'trail' | 'goalFx' | 'jackpot';
    name: string;
    rarity: 'common' | 'rare' | 'epic' | 'legendary';
    swatch: string;
    coinsBonus?: number;
    xpBonus?: number;
  } | null {
    this.sound.unlock();
    const today = getTodayKey();
    const freeAvailable = this.stats.lastFreeCrateDay !== today;
    if (!freeAvailable) {
      if (!paid || this.stats.coins < LOOT_CRATE_COST) return null;
      this.stats.coins -= LOOT_CRATE_COST;
    } else {
      this.stats.lastFreeCrateDay = today;
    }

    type PoolEntry = {
      category: 'skin' | 'ball' | 'arena' | 'trail' | 'goalFx';
      id: string;
      name: string;
      rarity: 'common' | 'rare' | 'epic' | 'legendary';
      swatch: string;
      weight: number;
    };
    const pool: PoolEntry[] = [];
    const rarityW = (r: string) => (r === 'legendary' ? 12 : r === 'epic' ? 24 : r === 'rare' ? 42 : 55);

    for (const s of SHOP_SKINS) {
      if (!this.stats.unlockedSkins.includes(s.id)) {
        pool.push({ category: 'skin', id: s.id, name: s.name, rarity: s.rarity, swatch: s.swatch, weight: rarityW(s.rarity) });
      }
    }
    for (const b of SHOP_BALLS) {
      if (!this.stats.unlockedBalls.includes(b.id)) {
        pool.push({ category: 'ball', id: b.id, name: b.name, rarity: b.rarity, swatch: b.swatch, weight: rarityW(b.rarity) });
      }
    }
    for (const a of SHOP_ARENAS) {
      if (!this.stats.unlockedArenas.includes(a.id)) {
        pool.push({ category: 'arena', id: a.id, name: a.name, rarity: a.rarity, swatch: a.swatch, weight: rarityW(a.rarity) });
      }
    }
    for (const t of SHOP_TRAILS) {
      if (!this.stats.unlockedTrails.includes(t.id)) {
        pool.push({ category: 'trail', id: t.id, name: t.name, rarity: t.rarity, swatch: t.swatch, weight: rarityW(t.rarity) });
      }
    }
    for (const g of SHOP_GOAL_FX) {
      if (!this.stats.unlockedGoalFx.includes(g.id)) {
        pool.push({ category: 'goalFx', id: g.id, name: g.name, rarity: g.rarity, swatch: g.swatch, weight: rarityW(g.rarity) });
      }
    }

    if (pool.length === 0) {
      const coinsBonus = 240 + Math.floor(Math.random() * 180);
      const xpBonus = 110;
      this.stats.coins += coinsBonus;
      this.stats.xp += xpBonus;
      persistSavedStats(this.stats);
      this.sound.playCupFanfare();
      this.previewShowroomFx();
      this.emitSnapshot(true);
      return {
        category: 'jackpot',
        name: `گنج طلایی +${coinsBonus} سکه`,
        rarity: 'legendary',
        swatch: 'linear-gradient(135deg, #facc15 0%, #f97316 100%)',
        coinsBonus,
        xpBonus,
      };
    }

    const totalW = pool.reduce((acc, p) => acc + p.weight, 0);
    let roll = Math.random() * totalW;
    let picked = pool[0];
    for (const entry of pool) {
      roll -= entry.weight;
      if (roll <= 0) {
        picked = entry;
        break;
      }
    }

    if (picked.category === 'skin') {
      this.stats.unlockedSkins.push(picked.id as StrikerSkinId);
      this.stats.equippedSkin = picked.id as StrikerSkinId;
      this.rebuildStrikers();
    } else if (picked.category === 'ball') {
      this.stats.unlockedBalls.push(picked.id as BallSkinId);
      this.stats.equippedBall = picked.id as BallSkinId;
      this.rebuildBallsVisuals();
    } else if (picked.category === 'arena') {
      this.stats.unlockedArenas.push(picked.id as ArenaId);
      this.stats.equippedArena = picked.id as ArenaId;
      this.rebuildArenaVisuals(picked.id as ArenaId);
    } else if (picked.category === 'trail') {
      this.stats.unlockedTrails.push(picked.id as TrailId);
      this.stats.equippedTrail = picked.id as TrailId;
    } else if (picked.category === 'goalFx') {
      this.stats.unlockedGoalFx.push(picked.id as GoalFxId);
      this.stats.equippedGoalFx = picked.id as GoalFxId;
    }

    this.stats.xp += 60;
    persistSavedStats(this.stats);
    this.sound.playCupFanfare();
    this.previewShowroomFx();
    this.emitSnapshot(true);
    return {
      category: picked.category,
      name: picked.name,
      rarity: picked.rarity,
      swatch: picked.swatch,
      xpBonus: 60,
    };
  }

  public claimBattlePassTier(tier: number): boolean {
    this.sound.unlock();
    const def = BATTLE_PASS_TIERS.find((t) => t.tier === tier);
    if (!def) return false;
    if (this.stats.battlePassClaimed.includes(tier)) return false;
    const lv = getLevelInfo(this.stats.xp).level;
    if (lv < def.reqLevel) return false;
    this.stats.battlePassClaimed.push(tier);
    this.stats.coins += def.coins;
    this.stats.xp += def.xp;
    persistSavedStats(this.stats);
    this.sound.playCupFanfare();
    this.spawnGoalFireworks(0, 0, 'goldnova');
    this.emitSnapshot(true);
    return true;
  }

  public getLeaderboardPayload(): LeaderboardSubmitPayload {
    return {
      playerId: this.stats.playerId,
      playerToken: this.stats.playerToken,
      name: this.stats.playerName,
      skin: this.stats.equippedSkin,
      mmr: this.stats.mmr,
      wins: this.stats.wins,
      bestSurvival: this.stats.bestSurvivalRally,
      fastestShotKmh: this.stats.fastestShotKmh,
      level: getLevelInfo(this.stats.xp).level,
    };
  }

  public syncLeaderboard(): void {
    void submitLeaderboardScore(this.getLeaderboardPayload());
  }

  private spawnGoalFireworks(x: number, z: number, fxId?: GoalFxId): void {
    const id = fxId ?? this.getActiveGoalFxId();
    const fx = SHOP_GOAL_FX.find((g) => g.id === id) ?? SHOP_GOAL_FX[0];
    this.spawnShockwave(x, z, fx.colors[0], 7.8, 0.7);
    this.spawnShockwave(x, z, fx.colors[1], 5.4, 0.52);
    const cnt = this.useLowPerfVisuals ? 20 : 42;
    this.burstParticles(x, 1.1, z, fx.colors[0], cnt, 14, 8.2);
    this.burstParticles(x, 1.2, z, fx.colors[1], Math.round(cnt * 0.75), 11, 10.5);
    this.burstParticles(x, 1.0, z, fx.colors[2], Math.round(cnt * 0.6), 12.5, 9.2);
  }

  // ---- Public API ----

  public setMode(mode: GameMode): void {
    this.sound.unlock();
    this.sound.playClick();
    this.mode = mode;
    if (mode === '2p' && this.cameraPreset === 'behind') {
      this.cameraPreset = 'overhead';
    }
    this.emitSnapshot(true);
  }

  public setDifficulty(difficulty: Difficulty): void {
    this.sound.unlock();
    this.sound.playClick();
    this.difficulty = difficulty;
    this.emitSnapshot(true);
  }

  public setTargetScore(score: number): void {
    this.sound.unlock();
    this.sound.playClick();
    this.targetScore = score;
    this.emitSnapshot(true);
  }

  public cycleCameraPreset(): void {
    this.sound.unlock();
    this.sound.playClick();
    const order: CameraPreset[] =
      this.mode === '2p' ? ['overhead', 'broadcast'] : ['broadcast', 'behind', 'overhead'];
    this.cameraPreset = order[(order.indexOf(this.cameraPreset) + 1) % order.length];
    this.emitSnapshot(true);
  }

  public cycleAudioMode(): void {
    this.sound.unlock();
    this.sound.cycleAudioMode();
    this.sound.playClick();
    this.emitSnapshot(true);
  }

  public toggleSfx(): void {
    this.sound.unlock();
    const next = !this.sound.isSfxOn();
    this.sound.setSfxEnabled(next);
    if (next) this.sound.playClick();
    this.emitSnapshot(true);
  }

  public setShopFocus(focus: ShopFocus): void {
    this.shopFocus = focus;
  }

  public claimMission(id: MissionId): boolean {
    this.sound.unlock();
    const def = MISSIONS.find((m) => m.id === id);
    if (!def) return false;
    if (this.stats.missionClaimed.includes(id)) return false;
    if ((this.stats.missionProgress[id] || 0) < def.target) return false;
    this.stats.missionClaimed.push(id);
    this.stats.coins += def.reward;
    this.stats.xp += def.xp;
    persistSavedStats(this.stats);
    this.sound.playCoin();
    this.emitSnapshot(true);
    return true;
  }

  public startOnlineMatch(
    client: ArenaNetClient,
    role: NetRole,
    opponentName: string,
    opponentSkin: string,
    arenaId: string,
    targetScore: number,
    matchCosmetics?: MatchCosmetics,
  ): void {
    this.sound.unlock();
    this.clearShopPreview();
    this.netClient = client;
    this.onlineRole = role;
    this.onlineOpponentName = opponentName || 'حریف آنلاین';
    const validSkins: StrikerSkinId[] = ['striker', 'samurai', 'valkyrie', 'titan'];
    this.onlineOpponentSkin = validSkins.includes(opponentSkin as StrikerSkinId)
      ? (opponentSkin as StrikerSkinId)
      : 'striker';
    const validBalls: BallSkinId[] = ['solar', 'frost', 'void', 'obsidian'];
    const validTrails: TrailId[] = ['solar', 'frost', 'neon', 'dragon'];
    const validGoalFx: GoalFxId[] = ['volcano', 'thunder', 'aurora', 'goldnova'];
    this.onlineMatchBall =
      matchCosmetics && validBalls.includes(matchCosmetics.ball as BallSkinId)
        ? (matchCosmetics.ball as BallSkinId)
        : this.stats.equippedBall;
    this.onlineMatchTrail =
      matchCosmetics && validTrails.includes(matchCosmetics.trail as TrailId)
        ? (matchCosmetics.trail as TrailId)
        : this.stats.equippedTrail;
    this.onlineMatchGoalFx =
      matchCosmetics && validGoalFx.includes(matchCosmetics.goalFx as GoalFxId)
        ? (matchCosmetics.goalFx as GoalFxId)
        : this.stats.equippedGoalFx;

    this.mode = 'online';
    this.shopFocus = 'none';
    this.targetScore = targetScore;
    this.p1Score = 0;
    this.p2Score = 0;
    this.lastMatchCoins = 0;
    this.lastMatchXp = 0;
    this.lastMatchMmrDelta = 0;
    this.winner = null;
    this.onlineTargetX = 0;
    this.onlineTargetZ = role === 'p1' ? ARENA.HALF_L - 2.6 : -(ARENA.HALF_L - 2.6);
    this.advanceMission('play_online', 1);
    persistSavedStats(this.stats);
    if (SHOP_ARENAS.some((a) => a.id === arenaId)) {
      this.rebuildArenaVisuals(arenaId as ArenaId);
    } else {
      this.rebuildStrikers();
    }
    this.clearPowerUps();
    this.clearBalls();
    this.spawnBall(0, 0, 0, 0, false);
    this.phase = 'countdown';
    this.countdownTimer = 3;
    this.emitSnapshot(true);
  }

  public setOnlinePing(ms: number): void {
    this.onlinePingMs = ms;
  }

  public showOnlineEmote(role: NetRole, text: string): void {
    this.onlineEmote = { id: this.onlineEmoteSeq++, role, text };
    this.onlineEmoteTimer = 2.6;
    this.sound.playClick();
    this.emitSnapshot(true);
  }

  public sendOnlineEmote(text: string): void {
    if (this.mode === 'online' && this.netClient) {
      this.netClient.sendEmote(text);
    }
  }

  public leaveOnlineMatch(): void {
    this.netClient = null;
    this.onlineRole = null;
    this.onlineOpponentName = '';
    this.onlineMatchBall = null;
    this.onlineMatchTrail = null;
    this.onlineMatchGoalFx = null;
    this.onlinePingMs = 0;
    this.onlineEmote = null;
    if (this.mode === 'online') this.mode = '1p';
    this.rebuildArenaVisuals(this.stats.equippedArena);
    this.rebuildBallsVisuals();
    this.returnToMenu();
  }

  public applyNetState(pkt: NetStatePacket): void {
    if (this.mode !== 'online') return;
    this.p1Score = pkt.p1Score;
    this.p2Score = pkt.p2Score;
    this.timeRemaining = pkt.timeRemaining;
    this.isOvertime = pkt.isOvertime;
    this.countdownTimer = pkt.countdownValue;
    this.rallyCount = pkt.rallyCount;
    this.slowMoTimer = pkt.slowMoTimer;
    this.lastScorer = pkt.lastScorer;

    if (pkt.phase === 'lobby') {
      return;
    }
    if (pkt.phase === 'gameover' && this.phase !== 'gameover') {
      const iWon = pkt.winner === this.onlineRole;
      this.winner = pkt.winner;
      this.phase = 'gameover';
      const bonus = iWon ? 120 : 45;
      const xpBonus = iWon ? 90 : 35;
      this.stats.coins += bonus;
      this.stats.xp += xpBonus;
      this.lastMatchCoins += bonus;
      this.lastMatchXp += xpBonus;
      const mmrDelta = iWon ? 28 + Math.min(12, this.stats.streak * 2) : -14;
      this.stats.mmr = Math.max(0, Math.min(5000, this.stats.mmr + mmrDelta));
      this.lastMatchMmrDelta = mmrDelta;
      if (iWon) {
        this.stats.wins++;
        this.stats.streak++;
        if (this.stats.streak > this.stats.bestStreak) this.stats.bestStreak = this.stats.streak;
      } else {
        this.stats.losses++;
        this.stats.streak = 0;
      }
      persistSavedStats(this.stats);
      this.syncLeaderboard();
      this.sound.playVictory(iWon);
      this.emitSnapshot(true);
      return;
    }
    if (pkt.phase !== 'gameover') {
      this.phase = pkt.phase;
    }

    // Smoothly interpolate server-authoritative strikers
    const lerpS = (s: StrikerState, ns: NetStatePacket['p1']) => {
      s.prevPos.copy(s.pos);
      const isMe = s.team === this.onlineRole;
      const blend = isMe ? 0.55 : 0.42;
      s.pos.x += (ns.x - s.pos.x) * blend;
      s.pos.z += (ns.z - s.pos.z) * blend;
      s.vel.set(ns.vx, 0, ns.vz);
      s.radius = ns.r;
      s.dashTimer = ns.d ? 0.12 : 0;
      s.dashCooldown = ns.dc;
      s.frozenTimer = ns.f ? 1.0 : 0;
      s.fireReady = !!ns.fr;
      s.megaTimer = ns.m;
      s.wallTimer = ns.w;
      s.speedTimer = ns.sp;
      s.curveTimer = ns.cv;
      s.superCharge = ns.sc;
      s.superActive = !!ns.sa;
      s.hitFlash = ns.hf;
      s.swingTimer = ns.sw;
    };
    lerpS(this.p1, pkt.p1);
    lerpS(this.p2, pkt.p2);

    // Sync balls (reuse meshes, spawn/remove as needed for multiball)
    while (this.balls.length > pkt.balls.length) {
      const rm = this.balls.pop();
      if (rm) {
        this.scene.remove(rm.visual.root);
        this.scene.remove(rm.trailMesh);
        rm.trailGeo.dispose();
        rm.trailMat.dispose();
      }
    }
    for (let i = 0; i < pkt.balls.length; i++) {
      const nb = pkt.balls[i];
      let b = this.balls[i];
      if (!b) {
        b = this.spawnBall(nb.x, nb.z, nb.vx, nb.vz, !!nb.fire);
      } else {
        b.pos.x += (nb.x - b.pos.x) * 0.55;
        b.pos.z += (nb.z - b.pos.z) * 0.55;
        b.vel.set(nb.vx, 0, nb.vz);
        b.fire = !!nb.fire;
        b.lastHitter = nb.hitter;
      }
    }

    // Sync power-ups
    const incomingIds = new Set(pkt.powerUps.map((p) => p.id));
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      if (!incomingIds.has(this.powerUps[i].id)) {
        this.scene.remove(this.powerUps[i].visual.root);
        this.powerUps.splice(i, 1);
      }
    }
    for (const np of pkt.powerUps) {
      let existing = this.powerUps.find((p) => p.id === np.id);
      if (!existing) {
        const pt = np.type as PowerUpType;
        const visual = buildPowerUpMesh(pt);
        visual.root.position.set(np.x, 0, np.z);
        this.scene.add(visual.root);
        this.powerUps.push({
          id: np.id,
          type: pt,
          pos: new THREE.Vector3(np.x, 0, np.z),
          age: 0,
          visual,
        });
      }
    }

    // Fire audio & visual juice for server events
    for (const ev of pkt.events || []) {
      const kind = String(ev.kind || '');
      const x = Number(ev.x || 0);
      const z = Number(ev.z || 0);
      if (kind === 'hit') {
        const hk = String(ev.hitKind || 'normal');
        const kmh = Number(ev.speedKmh || 0);
        if (kmh > this.matchFastestKmh) this.matchFastestKmh = kmh;
        this.sound.playPaddleHit(Math.min(1, kmh / 160), hk !== 'normal');
        this.shakeIntensity = Math.max(this.shakeIntensity, hk === 'super' ? 0.65 : 0.18);
        this.burstParticles(x, 0.5, z, hk === 'super' ? 0xfacc15 : 0x38bdf8, hk === 'super' ? 22 : 9, 8);
      } else if (kind === 'wall') {
        this.sound.playWallHit(0.6);
        this.burstParticles(x, 0.4, z, 0xffd166, 6, 4.5);
      } else if (kind === 'post') {
        this.sound.playNearMiss();
      } else if (kind === 'dash') {
        this.sound.playDash();
        this.spawnShockwave(x, z, ev.team === 'p1' ? 0x22d3ee : 0xf59e0b, 2.8, 0.34);
      } else if (kind === 'super') {
        this.sound.playSuperShot();
        this.spawnShockwave(x, z, 0xfacc15, 6.0, 0.52);
        this.pushBanner('fire', 'سوپر شوت اتمی!', (ev.team as NetRole) || 'p1');
      } else if (kind === 'powerup') {
        const pt = (ev.powerType as PowerUpType) || 'fire';
        this.sound.playPowerUp(pt);
        this.pushBanner(pt, POWERUP_META[pt].label, (ev.owner as NetRole) || 'p1');
      } else if (kind === 'goal') {
        const scorer = (ev.scorer as NetRole) || 'p1';
        const iScored = scorer === this.onlineRole;
        this.sound.playGoal(iScored);
        this.shakeIntensity = 0.92;
        this.crowdExcitement = 1.0;
        this.spawnGoalFireworks(x, z);
        if (iScored) {
          this.stats.totalGoals++;
          this.stats.coins += 25;
          this.stats.xp += 20;
          this.lastMatchCoins += 25;
          this.lastMatchXp += 20;
          this.goalCallout = 'گل فوق‌العاده! +۲۵ سکه';
          persistSavedStats(this.stats);
        } else {
          this.goalCallout = `${this.onlineOpponentName} گل زد!`;
        }
      } else if (kind === 'overtime') {
        this.sound.playWhistle(true);
      } else if (kind === 'go') {
        this.sound.playCountdownTick(true);
      }
    }
  }

  private advanceMission(id: MissionId, value: number, isMax = false): void {
    const prev = this.stats.missionProgress[id] || 0;
    const next = isMax ? Math.max(prev, value) : prev + value;
    if (next !== prev) {
      this.stats.missionProgress[id] = next;
    }
  }

  public nextCupRound(): void {
    if (this.mode !== 'cup' || this.cupRound >= 2) return;
    this.cupRound++;
    this.startMatch('cup', true);
  }

  public startMatch(modeOverride?: GameMode, keepCupRound = false): void {
    this.sound.unlock();
    this.sound.playClick();
    if (modeOverride) {
      this.mode = modeOverride;
      if (modeOverride === '2p') this.cameraPreset = 'overhead';
    }
    if (this.mode === 'cup') {
      if (!keepCupRound) this.cupRound = 0;
      this.cupCompleted = false;
      this.difficulty = this.cupRound === 0 ? 'easy' : this.cupRound === 1 ? 'pro' : 'legend';
      this.targetScore = this.cupRound === 2 ? 5 : 4;
    }
    this.shopFocus = 'none';
    this.p1Score = 0;
    this.p2Score = 0;
    this.survivalLives = 3;
    this.survivalHits = 0;
    this.slowMoTimer = 0;
    this.timeRemaining = this.mode === 'survival' ? 999 : ARENA.MATCH_SECONDS;
    this.isOvertime = false;
    this.lastScorer = null;
    this.winner = null;
    this.rallyCount = 0;
    this.matchFastestKmh = 0;
    this.lastMatchCoins = 0;
    this.lastMatchXp = 0;
    this.lastMatchMmrDelta = 0;
    this.comboBonusCoins = 0;
    this.goalCallout = null;
    this.newRecord = false;
    this.banner = null;
    this.bannerTimer = 0;
    this.p1.superCharge = 0;
    this.p1.superActive = false;
    this.p2.superCharge = 0;
    this.p2.superActive = false;
    this.powerUpSpawnTimer = this.mode === 'survival' ? 3.5 : 4.5;
    this.clearPowerUps();
    this.resetRound(Math.random() > 0.5 ? 'p1' : 'p2');
    this.phase = 'countdown';
    this.countdownTimer = 2.4;
    this.lastCountdownInt = 4;
    this.crowdExcitement = 0.45;
    this.sound.setCrowdExcitement(0.45);
    this.emitSnapshot(true);
  }

  public returnToMenu(): void {
    this.sound.unlock();
    this.sound.playClick();
    this.phase = 'menu';
    this.clearPowerUps();
    this.resetRound(null);
    this.emitSnapshot(true);
  }

  public togglePause(): void {
    this.sound.unlock();
    this.sound.playClick();
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emitSnapshot(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastFrameTime = performance.now();
      this.emitSnapshot(true);
    }
  }

  public triggerDash(team: 'p1' | 'p2'): void {
    if (this.phase !== 'playing') return;
    if (this.mode === 'online') {
      this.pendingNetDash = true;
      return;
    }
    const s = team === 'p1' ? this.p1 : this.p2;
    if (s.dashCooldown > 0 || s.frozenTimer > 0) return;
    s.dashTimer = ARENA.DASH_DURATION;
    s.dashCooldown = ARENA.DASH_COOLDOWN;
    s.swingTimer = 0.25;
    const speed = Math.hypot(s.vel.x, s.vel.z);
    if (speed > 1.2) {
      s.dashDir.set(s.vel.x / speed, s.vel.z / speed);
    } else {
      const tb = this.balls[0];
      if (tb) {
        const dx = tb.pos.x - s.pos.x;
        const dz = tb.pos.z - s.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        s.dashDir.set(dx / d, dz / d);
      } else {
        s.dashDir.set(0, team === 'p1' ? -1 : 1);
      }
    }
    const arena = SHOP_ARENAS.find((a) => a.id === this.stats.equippedArena) ?? SHOP_ARENAS[0];
    const dashColor = team === 'p1' ? arena.p1Accent : arena.p2Accent;
    this.sound.playDash();
    this.haptic(16);
    this.spawnShockwave(s.pos.x, s.pos.z, dashColor, 2.8, 0.34);
    this.burstParticles(s.pos.x, 0.35, s.pos.z, dashColor, 14, 7.5, 1.8);
  }

  public triggerSuperShot(team: 'p1' | 'p2'): void {
    if (this.phase !== 'playing') return;
    if (this.mode === 'online') {
      this.pendingNetSuper = true;
      return;
    }
    const s = team === 'p1' ? this.p1 : this.p2;
    if (s.superCharge < 100 || s.frozenTimer > 0) return;
    s.superCharge = 0;
    s.superActive = true;
    s.fireReady = true;
    s.dashTimer = ARENA.DASH_DURATION * 1.15;
    s.dashCooldown = 0.4;
    s.swingTimer = 0.38;
    if (team === 'p1') {
      this.advanceMission('super_2', 1);
      persistSavedStats(this.stats);
    }
    const tb = this.balls[0];
    if (tb) {
      const dx = tb.pos.x - s.pos.x;
      const dz = tb.pos.z - s.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      s.dashDir.set(dx / d, dz / d);
      if (d < 3.6) {
        tb.fire = true;
        tb.lastHitter = team;
        tb.vel.set((dx / d) * 14, 0, (team === 'p1' ? -1 : 1) * ARENA.MAX_BALL_SPEED);
        tb.spin = THREE.MathUtils.clamp(dx * 2.5, -9.5, 9.5);
        s.superActive = false;
        s.fireReady = false;
      }
    } else {
      s.dashDir.set(0, team === 'p1' ? -1 : 1);
    }
    this.sound.playSuperShot();
    this.haptic(38);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.72);
    this.spawnShockwave(s.pos.x, s.pos.z, 0xfacc15, 6.2, 0.55);
    this.spawnShockwave(s.pos.x, s.pos.z, 0xff5a1f, 4.4, 0.4);
    this.burstParticles(s.pos.x, 0.6, s.pos.z, 0xfacc15, 28, 12, 4.5);
    this.pushBanner('fire', 'سوپر شوت اتمی!', team);
    this.emitSnapshot(true);
  }

  private resetRound(serveToward: 'p1' | 'p2' | null): void {
    this.clearBalls();
    this.p1.pos.set(0, 0, ARENA.HALF_L - 2.6);
    this.p1.prevPos.copy(this.p1.pos);
    this.p1.vel.set(0, 0, 0);
    this.p1.frozenTimer = 0;
    this.p1.dashTimer = 0;
    this.p1.megaTimer = 0;
    this.p1.wallTimer = 0;
    this.p1.speedTimer = 0;
    this.p1.curveTimer = 0;
    this.p1.fireReady = false;
    this.p1.superActive = false;
    this.p1.radius = ARENA.PADDLE_RADIUS;

    this.p2.pos.set(0, 0, -ARENA.HALF_L + 2.6);
    this.p2.prevPos.copy(this.p2.pos);
    this.p2.vel.set(0, 0, 0);
    this.p2.frozenTimer = 0;
    this.p2.dashTimer = 0;
    this.p2.megaTimer = 0;
    this.p2.wallTimer = 0;
    this.p2.speedTimer = 0;
    this.p2.curveTimer = 0;
    this.p2.fireReady = false;
    this.p2.superActive = false;
    this.p2.radius = ARENA.PADDLE_RADIUS;

    this.rallyCount = 0;
    this.goalLocked = false;
    this.scoredBall = null;
    this.hitStopTimer = 0;
    this.slowMoTimer = 0;
    this.goalCallout = null;
    this.comboBonusCoins = 0;
    const vx = (Math.random() - 0.5) * 7.5;
    const dir = serveToward === 'p1' ? 1 : serveToward === 'p2' ? -1 : Math.random() > 0.5 ? 1 : -1;
    const vz = dir * (this.phase === 'menu' ? 13.5 : this.mode === 'survival' ? 12.2 : 10.8);
    this.spawnBall(0, 0, vx, vz, false);
  }

  // ---- Input Binding ----

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointercancel', this.handlePointerUp);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    if (this.phase === 'playing') this.triggerDash('p1');
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = () => {
    this.contextLost = false;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
    } else if (e.code === 'KeyC') {
      this.cycleCameraPreset();
    } else if (e.code === 'KeyM') {
      this.cycleAudioMode();
    } else if (e.code === 'Space') {
      this.triggerDash('p1');
    } else if (e.code === 'KeyE' || e.code === 'ShiftLeft') {
      if (this.p1.superCharge >= 100) this.triggerSuperShot('p1');
      else this.triggerDash('p1');
    } else if (this.mode === '2p' && (e.code === 'Enter' || e.code === 'ShiftRight' || e.code === 'Slash')) {
      if (this.p2.superCharge >= 100) this.triggerSuperShot('p2');
      else this.triggerDash('p2');
    } else if (this.mode !== '2p' && e.code === 'ShiftRight') {
      this.triggerDash('p1');
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private raycastToPitch(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);
    const hit = _raycaster.ray.intersectPlane(_pitchPlane, _intersectPt);
    if (!hit) return null;
    return { x: hit.x, z: hit.z };
  }

  private haptic(ms: number): void {
    if (!this.isMobile || this.phase !== 'playing') return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      // Ignore unsupported browsers.
    }
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.sound.unlock();
    if (this.phase === 'menu' && this.shopFocus !== 'none') {
      this.shopDragging = true;
      this.shopDragLastX = e.clientX;
      return;
    }
    if (this.phase !== 'playing') return;
    const pt = this.raycastToPitch(e.clientX, e.clientY);
    if (!pt) return;
    const isSingle = this.mode !== '2p';
    const myRole: 'p1' | 'p2' = this.mode === 'online' && this.onlineRole === 'p2' ? 'p2' : 'p1';
    const team: 'p1' | 'p2' = this.mode === '2p' && pt.z < 0 ? 'p2' : myRole;

    // Double-tap dash on mobile touchscreens!
    if (e.pointerType === 'touch' && team === myRole) {
      const now = performance.now();
      if (now - this.lastTouchDownMs < 270) {
        const me = myRole === 'p1' ? this.p1 : this.p2;
        if (me.superCharge >= 100) this.triggerSuperShot(myRole);
        else this.triggerDash(myRole);
      }
      this.lastTouchDownMs = now;
    }
    const zOffset = e.pointerType === 'touch' && isSingle ? (myRole === 'p2' ? 1.45 : -1.45) : 0;
    this.pointerTargets.set(e.pointerId, { team, x: pt.x, z: pt.z + zOffset });
    if (team === myRole) {
      this.onlineTargetX = pt.x;
      this.onlineTargetZ = pt.z + zOffset;
      this.usingPointerP1 = true;
      this.lastPointerMoveP1 = performance.now();
    }
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events.
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.shopDragging && this.phase === 'menu' && this.shopFocus !== 'none') {
      const dx = e.clientX - this.shopDragLastX;
      this.shopDragLastX = e.clientX;
      this.shopOrbitOffset -= dx * 0.012;
      return;
    }
    if (this.phase !== 'playing') return;
    const pt = this.raycastToPitch(e.clientX, e.clientY);
    if (!pt) return;
    const isSingle = this.mode !== '2p';
    const myRole: 'p1' | 'p2' = this.mode === 'online' && this.onlineRole === 'p2' ? 'p2' : 'p1';
    if (e.pointerType === 'mouse' && isSingle) {
      this.pointerTargets.set(e.pointerId, { team: myRole, x: pt.x, z: pt.z });
      this.onlineTargetX = pt.x;
      this.onlineTargetZ = pt.z;
      this.usingPointerP1 = true;
      this.lastPointerMoveP1 = performance.now();
      return;
    }
    const existing = this.pointerTargets.get(e.pointerId);
    if (existing) {
      const zOffset = e.pointerType === 'touch' && isSingle ? (myRole === 'p2' ? 1.45 : -1.45) : 0;
      existing.x = pt.x;
      existing.z = pt.z + zOffset;
      if (existing.team === myRole) {
        this.onlineTargetX = pt.x;
        this.onlineTargetZ = pt.z + zOffset;
        this.lastPointerMoveP1 = performance.now();
      }
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    this.shopDragging = false;
    if (e.pointerType !== 'mouse') {
      this.pointerTargets.delete(e.pointerId);
    }
  };

  private handleResize(): void {
    const w = Math.max(this.container.clientWidth, 240);
    const h = Math.max(this.container.clientHeight, 200);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // ---- Main Loop ----

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const frameMs = now - this.lastFrameTime;
    const rawDt = Math.min(frameMs / 1000, 0.05);
    this.lastFrameTime = now;
    this.elapsed += rawDt;
    this.frameCounter++;

    // Adaptive performance governor: auto-step down resolution & shadows if a phone struggles.
    if (!this.isSoftwareGl && !this.perfTierDown && frameMs < 250) {
      this.slowFrameAvgMs = this.slowFrameAvgMs * 0.92 + frameMs * 0.08;
      if (this.slowFrameAvgMs > 36) {
        this.slowFrameStreak++;
        if (this.slowFrameStreak > 45) {
          this.perfTierDown = true;
          this.renderer.setPixelRatio(1);
          this.renderer.shadowMap.enabled = false;
          this.keyLight.castShadow = false;
        }
      } else {
        this.slowFrameStreak = Math.max(0, this.slowFrameStreak - 1);
      }
    }

    if (!this.contextLost) {
      this.update(rawDt);
      this.renderer.render(this.scene, this.camera);
    }

    const snapInterval = this.phase === 'menu' ? 250 : this.isMobile ? 105 : 70;
    if (now - this.lastSnapTime > snapInterval) {
      this.emitSnapshot(false);
      this.lastSnapTime = now;
    }

    this.scheduleNextFrame();
  }

  private update(dt: number): void {
    if (this.phase === 'paused') {
      this.updateCamera(dt);
      this.updateParticles(dt * 0.25);
      return;
    }

    if (this.onlineEmoteTimer > 0) {
      this.onlineEmoteTimer -= dt;
      if (this.onlineEmoteTimer <= 0) this.onlineEmote = null;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner = null;
    }

    // Online authoritative mode: skip local physics, send inputs @ 30Hz, render interpolated server truth!
    if (this.mode === 'online' && this.netClient) {
      if (this.phase === 'playing') {
        const myRole = this.onlineRole === 'p2' ? 'p2' : 'p1';
        const kbSpeed = 16.5;
        let ix = 0;
        let iz = 0;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
        if (ix !== 0 || iz !== 0) {
          const flip = myRole === 'p2' ? -1 : 1;
          this.onlineTargetX = THREE.MathUtils.clamp(this.onlineTargetX + ix * flip * kbSpeed * dt, -ARENA.HALF_W, ARENA.HALF_W);
          this.onlineTargetZ = THREE.MathUtils.clamp(this.onlineTargetZ + iz * flip * kbSpeed * dt, -ARENA.HALF_L, ARENA.HALF_L);
        }
        this.onlineInputAccum += dt;
        if (this.onlineInputAccum >= 1 / 30 || this.pendingNetDash || this.pendingNetSuper) {
          this.onlineInputAccum = 0;
          this.netClient.sendInput(this.onlineTargetX, this.onlineTargetZ, this.pendingNetDash, this.pendingNetSuper);
          this.pendingNetDash = false;
          this.pendingNetSuper = false;
        }
      }
      this.updateParticles(dt);
      this.updateVisuals(dt);
      this.updateCamera(dt);
      return;
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      this.updateCamera(dt);
      return;
    }

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const currentInt = Math.ceil(this.countdownTimer);
      if (currentInt < this.lastCountdownInt && currentInt >= 1 && currentInt <= 3) {
        this.lastCountdownInt = currentInt;
        this.sound.playCountdownTick(false);
        this.emitSnapshot(true);
      }
      if (this.countdownTimer <= 0) {
        this.phase = 'playing';
        this.sound.playCountdownTick(true);
        this.emitSnapshot(true);
      }
      this.updateVisuals(dt);
      this.updateCamera(dt);
      return;
    }

    if (this.phase === 'goal') {
      this.goalPauseTimer -= dt;
      this.crowdExcitement = THREE.MathUtils.damp(this.crowdExcitement, 1.0, 6, dt);
      this.sound.setCrowdExcitement(this.crowdExcitement);

      // Gently roll the scoring ball into the net chamber so it never freezes or clips out.
      if (this.scoredBall) {
        const sb = this.scoredBall;
        const ghw = ARENA.GOAL_HALF_W;
        const br = ARENA.BALL_RADIUS;
        const hl = ARENA.HALF_L;
        const maxNetZ = hl + ARENA.GOAL_DEPTH - br - 0.22;
        const minNetZ = hl + br + 0.08;
        sb.vel.multiplyScalar(Math.exp(-4.8 * dt));
        sb.pos.x += sb.vel.x * dt;
        sb.pos.z += sb.vel.z * dt;
        sb.pos.x = THREE.MathUtils.clamp(sb.pos.x, -(ghw - br - 0.2), ghw - br - 0.2);
        if (this.lastScorer === 'p2') {
          sb.pos.z = THREE.MathUtils.clamp(sb.pos.z, minNetZ, maxNetZ);
        } else {
          sb.pos.z = THREE.MathUtils.clamp(sb.pos.z, -maxNetZ, -minNetZ);
        }
      }

      const goalDt = dt * 0.45; // Cinematic slow-motion goal replay feel!
      this.updateParticles(goalDt);
      this.updateVisuals(goalDt);
      this.updateCamera(dt);
      if (this.goalPauseTimer <= 0) {
        if (this.checkVictoryAfterGoal()) return;
        const serveTo = this.lastScorer === 'p1' ? 'p2' : 'p1';
        this.resetRound(serveTo);
        this.phase = 'playing';
        this.sound.playWhistle(false);
        this.emitSnapshot(true);
      }
      return;
    }

    if (this.phase === 'playing') {
      if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
      if (this.mode !== 'survival' && !this.isOvertime) {
        this.timeRemaining -= dt;
        if (this.timeRemaining <= 0) {
          this.timeRemaining = 0;
          if (this.p1Score === this.p2Score) {
            this.isOvertime = true;
            this.pushBanner('fire', 'وقت اضافه · گل طلایی!', 'p1');
          } else {
            this.finishMatch(this.p1Score > this.p2Score ? 'p1' : 'p2');
            return;
          }
        }
      }

      this.powerUpSpawnTimer -= dt;
      if (this.powerUpSpawnTimer <= 0) {
        this.spawnPowerUp();
        this.powerUpSpawnTimer = 6.2 + Math.random() * 4.2;
      }
    }

    const worldScale = this.phase === 'playing' && this.slowMoTimer > 0 ? 0.56 : 1.0;
    const worldDt = dt * worldScale;

    if (this.phase === 'menu') {
      this.driveAI(this.p1, dt, 'pro', true);
      this.driveAI(this.p2, dt, 'pro', true);
    } else if (this.phase === 'playing') {
      this.driveHumanP1(dt); // Player stays snappy full-speed during Slow-Mo!
      if (this.mode === '2p') this.driveHumanP2(worldDt);
      else this.driveAI(this.p2, worldDt, this.difficulty, false);
    }

    const subSteps = 4;
    const subDt = worldDt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      if (this.stepPhysics(subDt)) break;
    }

    this.updatePowerUps(worldDt);
    this.updateParticles(worldDt);
    this.updateVisuals(dt);
    this.updateCamera(dt);

    this.crowdExcitement = THREE.MathUtils.damp(
      this.crowdExcitement,
      0.18 + Math.min(0.45, this.rallyCount * 0.045),
      2.2,
      dt,
    );
    this.sound.setCrowdExcitement(this.crowdExcitement);
  }

  private clampStrikerToHalf(s: StrikerState): void {
    const r = s.radius;
    s.pos.x = THREE.MathUtils.clamp(s.pos.x, -ARENA.HALF_W + r + 0.08, ARENA.HALF_W - r - 0.08);
    if (s.team === 'p1') {
      s.pos.z = THREE.MathUtils.clamp(s.pos.z, ARENA.CENTER_GAP + r, ARENA.HALF_L - r - 0.14);
    } else {
      s.pos.z = THREE.MathUtils.clamp(s.pos.z, -ARENA.HALF_L + r + 0.14, -ARENA.CENTER_GAP - r);
    }
    const bevelSum = ARENA.HALF_W + ARENA.HALF_L - ARENA.CORNER_BEVEL - r * 1.15;
    const absSum = Math.abs(s.pos.x) + Math.abs(s.pos.z);
    if (absSum > bevelSum) {
      const over = (absSum - bevelSum) * 0.5;
      s.pos.x -= Math.sign(s.pos.x) * over;
      s.pos.z -= Math.sign(s.pos.z) * over;
    }
  }

  private updateStrikerTimers(s: StrikerState, dt: number): void {
    s.prevPos.copy(s.pos);
    if (s.dashCooldown > 0) s.dashCooldown = Math.max(0, s.dashCooldown - dt);
    if (s.frozenTimer > 0) s.frozenTimer = Math.max(0, s.frozenTimer - dt);
    if (s.wallTimer > 0) s.wallTimer = Math.max(0, s.wallTimer - dt);
    if (s.speedTimer > 0) s.speedTimer = Math.max(0, s.speedTimer - dt);
    if (s.curveTimer > 0) s.curveTimer = Math.max(0, s.curveTimer - dt);
    if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt * 4);
    if (s.swingTimer > 0) s.swingTimer = Math.max(0, s.swingTimer - dt);
    if (s.megaTimer > 0) {
      s.megaTimer = Math.max(0, s.megaTimer - dt);
      s.radius = ARENA.PADDLE_MEGA_RADIUS;
    } else {
      s.radius = ARENA.PADDLE_RADIUS;
    }
  }

  private getSpeedBonus(s: StrikerState): number {
    const lv = s.team === 'p1' ? this.stats.upgrades.speed - 1 : 0;
    const upMult = 1 + lv * 0.08;
    return upMult * (s.speedTimer > 0 ? 1.45 : 1.0);
  }

  private applyDashIfActive(s: StrikerState, dt: number): boolean {
    if (s.dashTimer <= 0) return false;
    s.dashTimer = Math.max(0, s.dashTimer - dt);
    const dashSpeed = 30.0 * this.getSpeedBonus(s);
    s.pos.x += s.dashDir.x * dashSpeed * dt;
    s.pos.z += s.dashDir.y * dashSpeed * dt;
    this.clampStrikerToHalf(s);
    s.vel.set((s.pos.x - s.prevPos.x) / Math.max(dt, 0.001), 0, (s.pos.z - s.prevPos.z) / Math.max(dt, 0.001));
    return true;
  }

  private driveHumanP1(dt: number): void {
    const s = this.p1;
    this.updateStrikerTimers(s, dt);
    if (s.frozenTimer > 0) {
      s.vel.set(0, 0, 0);
      return;
    }
    if (this.applyDashIfActive(s, dt)) return;

    let kx = 0;
    let kz = 0;
    const isSingle = this.mode !== '2p';
    if (this.keys.has('KeyA') || (isSingle && this.keys.has('ArrowLeft'))) kx -= 1;
    if (this.keys.has('KeyD') || (isSingle && this.keys.has('ArrowRight'))) kx += 1;
    if (this.keys.has('KeyW') || (isSingle && this.keys.has('ArrowUp'))) kz -= 1;
    if (this.keys.has('KeyS') || (isSingle && this.keys.has('ArrowDown'))) kz += 1;

    if (kx !== 0 || kz !== 0) {
      this.usingPointerP1 = false;
      for (const [pid, target] of this.pointerTargets.entries()) {
        if (target.team === 'p1') this.pointerTargets.delete(pid);
      }
      const len = Math.hypot(kx, kz);
      const moveSpd = 17.8 * this.getSpeedBonus(s);
      s.pos.x += (kx / len) * moveSpd * dt;
      s.pos.z += (kz / len) * moveSpd * dt;
    } else {
      let p1Target: { x: number; z: number } | null = null;
      for (const t of this.pointerTargets.values()) {
        if (t.team === 'p1') p1Target = t;
      }
      if (p1Target && (this.usingPointerP1 || performance.now() - this.lastPointerMoveP1 < 8000)) {
        const follow = 1 - Math.exp(-26 * dt);
        s.pos.x = THREE.MathUtils.lerp(s.pos.x, p1Target.x, follow);
        s.pos.z = THREE.MathUtils.lerp(s.pos.z, p1Target.z, follow);
      }
    }

    this.clampStrikerToHalf(s);
    s.vel.set((s.pos.x - s.prevPos.x) / Math.max(dt, 0.001), 0, (s.pos.z - s.prevPos.z) / Math.max(dt, 0.001));
  }

  private driveHumanP2(dt: number): void {
    const s = this.p2;
    this.updateStrikerTimers(s, dt);
    if (s.frozenTimer > 0) {
      s.vel.set(0, 0, 0);
      return;
    }
    if (this.applyDashIfActive(s, dt)) return;

    let kx = 0;
    let kz = 0;
    if (this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('ArrowUp')) kz -= 1;
    if (this.keys.has('ArrowDown')) kz += 1;

    if (kx !== 0 || kz !== 0) {
      const len = Math.hypot(kx, kz);
      s.pos.x += (kx / len) * 17.8 * dt;
      s.pos.z += (kz / len) * 17.8 * dt;
    } else {
      let p2Target: { x: number; z: number } | null = null;
      for (const t of this.pointerTargets.values()) {
        if (t.team === 'p2') p2Target = t;
      }
      if (p2Target) {
        const follow = 1 - Math.exp(-26 * dt);
        s.pos.x = THREE.MathUtils.lerp(s.pos.x, p2Target.x, follow);
        s.pos.z = THREE.MathUtils.lerp(s.pos.z, p2Target.z, follow);
      }
    }

    this.clampStrikerToHalf(s);
    s.vel.set((s.pos.x - s.prevPos.x) / Math.max(dt, 0.001), 0, (s.pos.z - s.prevPos.z) / Math.max(dt, 0.001));
  }

  private driveAI(s: StrikerState, dt: number, level: Difficulty, isDemo: boolean): void {
    this.updateStrikerTimers(s, dt);
    if (s.frozenTimer > 0) {
      s.vel.set(0, 0, 0);
      return;
    }
    if (this.applyDashIfActive(s, dt)) return;

    const isP2 = s.team === 'p2';
    const homeZ = isP2 ? -ARENA.HALF_L + 2.4 : ARENA.HALF_L - 2.4;

    let bestBall: BallEntity | null = this.balls[0] ?? null;
    let bestThreat = -Infinity;
    for (const b of this.balls) {
      const towardMe = isP2 ? b.vel.z < 0 : b.vel.z > 0;
      const distGoal = isP2 ? b.pos.z + ARENA.HALF_L : ARENA.HALF_L - b.pos.z;
      const threat = (towardMe ? 20 : 0) + (ARENA.LENGTH - distGoal);
      if (threat > bestThreat) {
        bestThreat = threat;
        bestBall = b;
      }
    }

    const maxSpeed = isDemo ? 13.5 : level === 'easy' ? 9.2 : level === 'pro' ? 13.8 : 17.6;
    const wobble =
      !isDemo && level === 'easy'
        ? Math.sin(this.elapsed * 3.1 + (isP2 ? 0 : 2)) * 0.9
        : !isDemo && level === 'pro'
          ? Math.sin(this.elapsed * 2.5) * 0.25
          : 0;

    let targetX = 0;
    let targetZ = homeZ;

    if (bestBall) {
      const inMyHalf = isP2 ? bestBall.pos.z < -0.2 : bestBall.pos.z > 0.2;
      const headingTowardMe = isP2 ? bestBall.vel.z < -1.0 : bestBall.vel.z > 1.0;

      if (inMyHalf) {
        const aimOffset = level === 'legend' ? Math.sin(this.elapsed * 1.7) * 0.42 : 0;
        targetX = bestBall.pos.x + aimOffset + wobble;
        targetZ = bestBall.pos.z + (isP2 ? -0.45 : 0.45);
        if (isP2 && bestBall.pos.z < s.pos.z - 0.2) {
          targetX += s.pos.x > bestBall.pos.x ? 1.5 : -1.5;
          targetZ = Math.max(-ARENA.HALF_L + 1.4, bestBall.pos.z - 1.1);
        }
        if (!isP2 && bestBall.pos.z > s.pos.z + 0.2) {
          targetX += s.pos.x > bestBall.pos.x ? 1.5 : -1.5;
          targetZ = Math.min(ARENA.HALF_L - 1.4, bestBall.pos.z + 1.1);
        }
        if (
          !isDemo &&
          level !== 'easy' &&
          s.dashCooldown <= 0 &&
          Math.abs(bestBall.pos.z - s.pos.z) < 2.2 &&
          Math.abs(bestBall.pos.x - s.pos.x) < 1.3
        ) {
          this.triggerDash(s.team);
        }
      } else if (headingTowardMe) {
        const t = Math.abs((homeZ - bestBall.pos.z) / (bestBall.vel.z || 0.01));
        let predX = bestBall.pos.x + bestBall.vel.x * Math.min(t, 1.1);
        if (predX > ARENA.HALF_W) predX = ARENA.WIDTH - predX;
        if (predX < -ARENA.HALF_W) predX = -ARENA.WIDTH - predX;
        targetX = predX + wobble;
        targetZ = homeZ + (isP2 ? 1.2 : -1.2);
      } else {
        targetX = bestBall.pos.x * 0.42 + wobble;
        targetZ = homeZ + (isP2 ? 0.6 : -0.6);
      }
    }

    const dx = targetX - s.pos.x;
    const dz = targetZ - s.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.06) {
      const move = Math.min(dist, maxSpeed * dt);
      s.pos.x += (dx / dist) * move;
      s.pos.z += (dz / dist) * move;
    }

    this.clampStrikerToHalf(s);
    s.vel.set((s.pos.x - s.prevPos.x) / Math.max(dt, 0.001), 0, (s.pos.z - s.prevPos.z) / Math.max(dt, 0.001));
  }

  private stepPhysics(dt: number): boolean {
    if (this.goalLocked) return true;

    const hw = ARENA.HALF_W;
    const hl = ARENA.HALF_L;
    const ghw = ARENA.GOAL_HALF_W;
    const br = ARENA.BALL_RADIUS;
    const bev = ARENA.CORNER_BEVEL;
    const postR = 0.22;

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];

      if (Math.abs(b.spin) > 0.05) {
        const speed = Math.hypot(b.vel.x, b.vel.z);
        if (speed > 2) {
          const nx = -b.vel.z / speed;
          const nz = b.vel.x / speed;
          b.vel.x += nx * b.spin * dt * 2.2;
          b.vel.z += nz * b.spin * dt * 2.2;
        }
        b.spin *= Math.exp(-1.15 * dt);
      }

      const curSpeed = Math.hypot(b.vel.x, b.vel.z);
      if (curSpeed > ARENA.BASE_BALL_SPEED && !b.fire) {
        const drag = Math.exp(-0.22 * dt);
        b.vel.x *= drag;
        b.vel.z *= drag;
      } else if (curSpeed < 9.5 && curSpeed > 0.05) {
        const boost = 1 + 0.55 * dt;
        b.vel.x *= boost;
        b.vel.z *= boost;
      }

      b.pos.x += b.vel.x * dt;
      b.pos.z += b.vel.z * dt;

      // Side walls
      if (b.pos.x - br < -hw) {
        b.pos.x = -hw + br;
        b.vel.x = Math.abs(b.vel.x) * 0.99;
        this.onWallBounce(b, -hw, b.pos.z);
      } else if (b.pos.x + br > hw) {
        b.pos.x = hw - br;
        b.vel.x = -Math.abs(b.vel.x) * 0.99;
        this.onWallBounce(b, hw, b.pos.z);
      }

      // Angled corner bevels (exact Math.SQRT2 match!)
      const bevelLimit = hw + hl - bev - br * Math.SQRT2;
      const sx = Math.sign(b.pos.x) || 1;
      const sz = Math.sign(b.pos.z) || 1;
      const sum = Math.abs(b.pos.x) + Math.abs(b.pos.z);
      if (sum > bevelLimit) {
        const nx = -sx * Math.SQRT1_2;
        const nz = -sz * Math.SQRT1_2;
        const pen = (sum - bevelLimit) * Math.SQRT1_2;
        b.pos.x += nx * pen;
        b.pos.z += nz * pen;
        const dot = b.vel.x * nx + b.vel.z * nz;
        if (dot < 0) {
          b.vel.x -= 2 * dot * nx;
          b.vel.z -= 2 * dot * nz;
          b.vel.x *= 1.04;
          b.vel.z *= 1.04;
          const idx = sz < 0 ? (sx < 0 ? 0 : 1) : sx < 0 ? 2 : 3;
          this.cornerFlash[idx] = 1.0;
          this.onWallBounce(b, b.pos.x, b.pos.z);
        }
      }

      // Subtle Laser-Guided Homing Curve toward enemy goal when 'curve' power-up is armed!
      if (b.lastHitter === 'p1' && this.p1.curveTimer > 0 && b.vel.z < -4) {
        const toX = 0 - b.pos.x;
        b.vel.x += THREE.MathUtils.clamp(toX, -4, 4) * dt * 2.1;
      } else if (b.lastHitter === 'p2' && this.p2.curveTimer > 0 && b.vel.z > 4) {
        const toX = 0 - b.pos.x;
        b.vel.x += THREE.MathUtils.clamp(toX, -4, 4) * dt * 2.1;
      }

      // Solid circular goal-post colliders at all 4 mouth corners so balls rebound cleanly instead of wedging.
      for (const px of [-ghw, ghw]) {
        for (const pz of [-hl, hl]) {
          const dx = b.pos.x - px;
          const dz = b.pos.z - pz;
          const dist = Math.hypot(dx, dz);
          const minD = br + postR;
          if (dist < minD && dist > 0.0001) {
            const nx = dx / dist;
            const nz = dz / dist;
            b.pos.x = px + nx * (minD + 0.01);
            b.pos.z = pz + nz * (minD + 0.01);
            const vn = b.vel.x * nx + b.vel.z * nz;
            if (vn < 0) {
              b.vel.x -= 1.98 * vn * nx;
              b.vel.z -= 1.98 * vn * nz;
              this.onWallBounce(b, px, pz);
              const nowMs = performance.now();
              if (this.phase === 'playing' && nowMs - this.lastPostClangTime > 650 && Math.abs(vn) > 12) {
                this.lastPostClangTime = nowMs;
                this.sound.playNearMiss();
                this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
              }
            }
          }
        }
      }

      // Energy Goal Shield Wall collision (consumes shield to block 1 incoming shot!)
      if (this.p1.wallTimer > 0 && b.pos.z + br > hl - 0.35 && b.vel.z > 0 && Math.abs(b.pos.x) < ghw + 0.25) {
        b.pos.z = hl - 0.35 - br;
        b.vel.z = -Math.max(Math.abs(b.vel.z), 18);
        this.p1.wallTimer = 0;
        this.sound.playShieldBlock();
        this.haptic(26);
        this.spawnShockwave(b.pos.x, hl - 0.25, 0x10b981, 4.2, 0.42);
        this.burstParticles(b.pos.x, 0.7, hl - 0.25, 0x10b981, 22, 9.5, 3.8);
      } else if (this.p2.wallTimer > 0 && b.pos.z - br < -hl + 0.35 && b.vel.z < 0 && Math.abs(b.pos.x) < ghw + 0.25) {
        b.pos.z = -hl + 0.35 + br;
        b.vel.z = Math.max(Math.abs(b.vel.z), 18);
        this.p2.wallTimer = 0;
        this.sound.playShieldBlock();
        this.haptic(20);
        this.spawnShockwave(b.pos.x, -hl + 0.25, 0x10b981, 4.2, 0.42);
        this.burstParticles(b.pos.x, 0.7, -hl + 0.25, 0x10b981, 22, 9.5, 3.8);
      }

      // End walls vs Goal openings (clean outer-wall bounce + mouth containment)
      const clearlyInsideMouth = Math.abs(b.pos.x) < ghw - br * 0.12;
      const inFrameZone = Math.abs(b.pos.x) < ghw + postR + br * 0.4;
      if (b.pos.z + br > hl) {
        if (!clearlyInsideMouth && (!inFrameZone || b.pos.z < hl + br * 0.25)) {
          b.pos.z = hl - br;
          b.vel.z = -Math.abs(b.vel.z) * 0.99;
          this.onWallBounce(b, b.pos.x, hl);
        } else if (clearlyInsideMouth && b.pos.z > hl + br * 0.35) {
          this.handleGoal('p2', b);
          return true;
        } else if (!clearlyInsideMouth && inFrameZone && b.pos.z >= hl + br * 0.25) {
          // Ball grazed inside the goal side frame: nudge cleanly back onto the mouth line.
          b.pos.x = Math.sign(b.pos.x || 1) * (ghw - br - 0.06);
          b.vel.x = -Math.sign(b.pos.x || 1) * Math.max(Math.abs(b.vel.x), 4.0);
        }
      } else if (b.pos.z - br < -hl) {
        if (!clearlyInsideMouth && (!inFrameZone || b.pos.z > -hl - br * 0.25)) {
          b.pos.z = -hl + br;
          b.vel.z = Math.abs(b.vel.z) * 0.99;
          this.onWallBounce(b, b.pos.x, -hl);
        } else if (clearlyInsideMouth && b.pos.z < -hl - br * 0.35) {
          this.handleGoal('p1', b);
          return true;
        } else if (!clearlyInsideMouth && inFrameZone && b.pos.z <= -hl - br * 0.25) {
          b.pos.x = Math.sign(b.pos.x || 1) * (ghw - br - 0.06);
          b.vel.x = -Math.sign(b.pos.x || 1) * Math.max(Math.abs(b.vel.x), 4.0);
        }
      }

      // Hard safety clamp against ever escaping past the back of the goal net without scoring
      const maxGoalZ = hl + ARENA.GOAL_DEPTH - br;
      if (Math.abs(b.pos.z) > maxGoalZ) {
        if (Math.abs(b.pos.x) < ghw + 0.2) {
          const scorer: 'p1' | 'p2' = b.pos.z < 0 ? 'p1' : 'p2';
          b.pos.z = Math.sign(b.pos.z) * (maxGoalZ - 0.15);
          this.handleGoal(scorer, b);
          return true;
        }
        b.pos.z = Math.sign(b.pos.z) * (hl - br);
        b.vel.z = -Math.sign(b.pos.z) * Math.max(Math.abs(b.vel.z), 8);
      }

      this.resolveBallStrikerCollision(b, this.p1);
      this.resolveBallStrikerCollision(b, this.p2);

      for (let j = i - 1; j >= 0; j--) {
        const b2 = this.balls[j];
        const dx = b.pos.x - b2.pos.x;
        const dz = b.pos.z - b2.pos.z;
        const dist = Math.hypot(dx, dz);
        const minD = br * 2;
        if (dist < minD && dist > 0.0001) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minD - dist) * 0.5;
          b.pos.x += nx * overlap;
          b.pos.z += nz * overlap;
          b2.pos.x -= nx * overlap;
          b2.pos.z -= nz * overlap;
          const rvx = b.vel.x - b2.vel.x;
          const rvz = b.vel.z - b2.vel.z;
          const sep = rvx * nx + rvz * nz;
          if (sep < 0) {
            b.vel.x -= sep * nx;
            b.vel.z -= sep * nz;
            b2.vel.x += sep * nx;
            b2.vel.z += sep * nz;
            this.burstParticles((b.pos.x + b2.pos.x) * 0.5, 0.5, (b.pos.z + b2.pos.z) * 0.5, 0xffe066, 8, 6);
          }
        }
      }

      const finalSpeed = Math.hypot(b.vel.x, b.vel.z);
      if (finalSpeed > ARENA.MAX_BALL_SPEED) {
        const k = ARENA.MAX_BALL_SPEED / finalSpeed;
        b.vel.x *= k;
        b.vel.z *= k;
      }

      if (finalSpeed < 2.2) {
        b.stuckTimer += dt;
        if (b.stuckTimer > 0.45) {
          b.vel.x += -Math.sign(b.pos.x || 1) * 9;
          b.vel.z += -Math.sign(b.pos.z || 1) * 11;
          b.stuckTimer = 0;
        }
      } else {
        b.stuckTimer = 0;
      }
    }
    return false;
  }

  private resolveBallStrikerCollision(b: BallEntity, s: StrikerState): void {
    const dx = b.pos.x - s.pos.x;
    const dz = b.pos.z - s.pos.z;
    const dist = Math.hypot(dx, dz);
    const minDist = ARENA.BALL_RADIUS + s.radius;

    if (dist < minDist && dist > 0.0001) {
      const nx = dx / dist;
      const nz = dz / dist;
      b.pos.x = s.pos.x + nx * (minDist + 0.015);
      b.pos.z = s.pos.z + nz * (minDist + 0.015);

      const relVx = b.vel.x - s.vel.x;
      const relVz = b.vel.z - s.vel.z;
      const vn = relVx * nx + relVz * nz;

      if (vn < 0) {
        const isFireShot = s.fireReady || s.dashTimer > 0;
        const speedBefore = Math.hypot(b.vel.x, b.vel.z);
        const paddleSpeed = Math.hypot(s.vel.x, s.vel.z);

        b.vel.x = relVx - 2.02 * vn * nx + s.vel.x * 0.72;
        b.vel.z = relVz - 2.02 * vn * nz + s.vel.z * 0.72;

        let outSpeed = Math.hypot(b.vel.x, b.vel.z);
        const powerMult = s.team === 'p1' ? 1 + (this.stats.upgrades.power - 1) * 0.055 : 1;
        const survivalRamp = this.mode === 'survival' ? Math.min(1.38, 1 + this.rallyCount * 0.018) : 1;
        const isSuperHit = s.superActive;
        const desiredMin = isSuperHit
          ? ARENA.MAX_BALL_SPEED + 2
          : isFireShot
            ? ARENA.FIRE_SHOT_SPEED * powerMult
            : Math.max(ARENA.BASE_BALL_SPEED + 1.5, speedBefore * 1.04 + paddleSpeed * 0.25) * powerMult * survivalRamp;
        if (outSpeed < desiredMin) {
          const factor = desiredMin / (outSpeed || 1);
          b.vel.x *= factor;
          b.vel.z *= factor;
          outSpeed = desiredMin;
        }

        const tangentX = -nz;
        const tangentZ = nx;
        const lateralPaddleVel = s.vel.x * tangentX + s.vel.z * tangentZ;
        b.spin = THREE.MathUtils.clamp(lateralPaddleVel * 0.42, -9.5, 9.5);

        if (s.superActive) {
          b.fire = true;
          s.superActive = false;
          s.fireReady = false;
          this.hitStopTimer = 0.052;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.78);
          this.spawnShockwave(s.pos.x, s.pos.z, 0xfacc15, 5.5, 0.5);
          this.pushBanner('fire', 'سوپر شوت اتمی!', s.team);
        } else if (s.fireReady) {
          b.fire = true;
          s.fireReady = false;
          this.hitStopTimer = 0.04;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.52);
          this.spawnShockwave(s.pos.x, s.pos.z, 0xff5a1f, 3.6, 0.36);
          this.pushBanner('fire', 'شوت آتشین!', s.team);
        } else if (s.dashTimer > 0) {
          b.fire = true;
          this.hitStopTimer = 0.028;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.36);
          const arenaDash = SHOP_ARENAS.find((a) => a.id === this.stats.equippedArena) ?? SHOP_ARENAS[0];
          this.spawnShockwave(s.pos.x, s.pos.z, s.team === 'p1' ? arenaDash.p1Accent : arenaDash.p2Accent, 2.8, 0.32);
        } else if (outSpeed < 24) {
          b.fire = false;
        }

        b.lastHitter = s.team;
        s.hitFlash = 1.0;
        s.swingTimer = 0.28;
        this.rallyCount++;

        if (this.phase === 'playing' && s.team === 'p1') {
          if (isFireShot) this.advanceMission('fire_3', 1);
          this.advanceMission('rally_8', this.rallyCount, true);
        }

        // Charge Super Meter on every hit!
        const chargeBoost = s.team === 'p1' ? 1 + (this.stats.upgrades.charge - 1) * 0.22 : 1;
        s.superCharge = Math.min(100, s.superCharge + 18 * chargeBoost);

        // Survival mode accumulates total hits across all 3 lives + streak bonuses!
        if (this.mode === 'survival' && this.phase === 'playing') {
          if (s.team === 'p1') this.survivalHits++;
          if (this.survivalHits > this.stats.bestSurvivalRally) {
            this.stats.bestSurvivalRally = this.survivalHits;
            this.newRecord = true;
            persistSavedStats(this.stats);
          }
          if (this.survivalHits > 0 && this.survivalHits % 5 === 0 && s.team === 'p1') {
            this.stats.coins += 15;
            this.lastMatchCoins += 15;
            persistSavedStats(this.stats);
            this.sound.playCoin();
            this.pushBanner('multiball', `${this.survivalHits} دفاع! +۱۵ سکه`, 'p1');
          }
        }

        const kmh = Math.round(outSpeed * 4.4);
        if (kmh > this.matchFastestKmh) this.matchFastestKmh = kmh;
        if (this.phase === 'playing') {
          this.advanceMission('speed_125', kmh, true);
          if (kmh > this.stats.fastestShotKmh) {
            this.stats.fastestShotKmh = kmh;
            persistSavedStats(this.stats);
          }
        }

        const speedRatio = Math.min(1, outSpeed / ARENA.MAX_BALL_SPEED);
        if (this.phase === 'playing') {
          this.sound.playPaddleHit(speedRatio, isFireShot);
          this.haptic(isFireShot ? 24 : 9);
        }
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.12 + speedRatio * 0.2);

        const arena = SHOP_ARENAS.find((a) => a.id === this.stats.equippedArena) ?? SHOP_ARENAS[0];
        this.burstParticles(
          s.pos.x + nx * s.radius,
          0.45,
          s.pos.z + nz * s.radius,
          isFireShot ? 0xff5a1f : s.team === 'p1' ? arena.p1Accent : arena.p2Accent,
          isFireShot ? 28 : 12,
          isFireShot ? 11.5 : 6.5,
        );
      }
    }
  }

  private onWallBounce(b: BallEntity, x: number, z: number): void {
    const speed = Math.hypot(b.vel.x, b.vel.z);
    if (this.phase === 'playing') {
      this.sound.playWallHit(Math.min(1, speed / ARENA.MAX_BALL_SPEED));
    }
    this.burstParticles(x, 0.45, z, b.fire ? 0xff7722 : 0xffe4a3, b.fire ? 10 : 5, 5.2, 2.2);
  }

  private updatePowerUps(dt: number): void {
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const p = this.powerUps[i];
      p.age += dt;
      p.visual.crystal.rotation.y += dt * 2.2;
      p.visual.crystal.rotation.x += dt * 1.1;
      p.visual.crystal.position.y = 0.85 + Math.sin(p.age * 3.8) * 0.16;
      p.visual.ring.rotation.z -= dt * 1.6;
      p.visual.ring.rotation.x = Math.sin(p.age * 2.0) * 0.5;
      p.visual.beacon.scale.setScalar(0.9 + Math.sin(p.age * 4.5) * 0.12);

      if (p.age > 14) {
        this.scene.remove(p.visual.root);
        this.powerUps.splice(i, 1);
        continue;
      }

      let pickedBy: 'p1' | 'p2' | null = null;
      for (const b of this.balls) {
        if (Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) < ARENA.BALL_RADIUS + 0.78) {
          pickedBy = b.lastHitter ?? (b.vel.z < 0 ? 'p1' : 'p2');
          break;
        }
      }
      if (!pickedBy && Math.hypot(this.p1.pos.x - p.pos.x, this.p1.pos.z - p.pos.z) < this.p1.radius + 0.72) {
        pickedBy = 'p1';
      }
      if (!pickedBy && Math.hypot(this.p2.pos.x - p.pos.x, this.p2.pos.z - p.pos.z) < this.p2.radius + 0.72) {
        pickedBy = 'p2';
      }

      if (pickedBy) {
        this.applyPowerUp(p.type, pickedBy, p.pos.x, p.pos.z);
        this.scene.remove(p.visual.root);
        this.powerUps.splice(i, 1);
      }
    }
  }

  private applyPowerUp(type: PowerUpType, owner: 'p1' | 'p2', x: number, z: number): void {
    const mine = owner === 'p1' ? this.p1 : this.p2;
    const enemy = owner === 'p1' ? this.p2 : this.p1;
    const meta = POWERUP_META[type];
    this.burstParticles(x, 0.85, z, meta.colorHex, 24, 9.0, 4.0);
    if (this.phase === 'playing') this.sound.playPowerUp(type);

    if (type === 'fire') {
      mine.fireReady = true;
      for (const b of this.balls) b.fire = true;
    } else if (type === 'ice') {
      enemy.frozenTimer = ARENA.ICE_DURATION;
      this.burstParticles(enemy.pos.x, 0.7, enemy.pos.z, 0x7dd3fc, 22, 6.5, 3.0);
    } else if (type === 'mega') {
      mine.megaTimer = ARENA.MEGA_DURATION;
    } else if (type === 'lightning') {
      mine.speedTimer = 5.5;
      mine.superCharge = Math.min(100, mine.superCharge + 45);
      this.spawnShockwave(mine.pos.x, mine.pos.z, 0x06b6d4, 4.0, 0.4);
    } else if (type === 'wall') {
      mine.wallTimer = 7.0;
      this.spawnShockwave(0, owner === 'p1' ? ARENA.HALF_L - 0.5 : -ARENA.HALF_L + 0.5, 0x10b981, 3.8, 0.4);
    } else if (type === 'slowmo') {
      this.slowMoTimer = ARENA.SLOWMO_DURATION;
      this.spawnShockwave(x, z, 0x818cf8, 5.2, 0.55);
    } else if (type === 'curve') {
      mine.curveTimer = ARENA.CURVE_DURATION;
      this.spawnShockwave(mine.pos.x, mine.pos.z, 0xf43f5e, 3.6, 0.4);
    } else if (type === 'multiball') {
      if (this.balls.length < 2) {
        this.spawnBall(x, z, (Math.random() > 0.5 ? 1 : -1) * 9.5, (owner === 'p1' ? -1 : 1) * 14.5, false);
      }
    }

    if (this.phase === 'playing') {
      this.pushBanner(type, meta.label, owner);
    }
  }

  private pushBanner(type: PowerUpType, label: string, owner: 'p1' | 'p2'): void {
    this.banner = { type, label, owner, id: this.bannerId++ };
    this.bannerTimer = 2.2;
    this.emitSnapshot(true);
  }

  private handleGoal(scorer: 'p1' | 'p2', scoringBall: BallEntity): void {
    if (this.goalLocked || this.phase === 'goal' || this.phase === 'gameover') return;
    this.goalLocked = true;
    this.hitStopTimer = 0;

    const arena = SHOP_ARENAS.find((a) => a.id === this.stats.equippedArena) ?? SHOP_ARENAS[0];
    if (this.phase === 'menu') {
      this.burstParticles(scoringBall.pos.x, 0.9, scoringBall.pos.z, scorer === 'p1' ? arena.p1Accent : arena.p2Accent, 35, 11, 5);
      this.resetRound(scorer === 'p1' ? 'p2' : 'p1');
      return;
    }

    // Clamp & slow the scoring ball inside the goal chamber so it settles visibly in the net.
    const ghw = ARENA.GOAL_HALF_W;
    const br = ARENA.BALL_RADIUS;
    const hl = ARENA.HALF_L;
    scoringBall.pos.x = THREE.MathUtils.clamp(scoringBall.pos.x, -(ghw - br - 0.2), ghw - br - 0.2);
    scoringBall.pos.z = scorer === 'p2' ? hl + br + 0.14 : -(hl + br + 0.14);
    scoringBall.vel.set(scoringBall.vel.x * 0.22, 0, Math.sign(scorer === 'p2' ? 1 : -1) * 5.2);
    scoringBall.spin = 0;
    this.scoredBall = scoringBall;

    // Remove extra multiball spheres (AND their trail meshes!) so nothing lingers or leaks.
    for (let i = this.balls.length - 1; i >= 0; i--) {
      if (this.balls[i] !== scoringBall) {
        const eb = this.balls[i];
        this.scene.remove(eb.visual.root);
        this.scene.remove(eb.trailMesh);
        eb.trailGeo.dispose();
        eb.trailMat.dispose();
        this.balls.splice(i, 1);
      }
    }

    // Compute hype callout & combo bonus!
    this.comboBonusCoins = 0;
    if (scorer === 'p1') {
      this.p1Score++;
      this.p2GoalFlash = 1.0;
      this.stats.totalGoals++;
      this.advanceMission('goals_5', 1);
      const baseCoins = 20;
      const rallyBonus = this.rallyCount >= 6 ? 25 : this.rallyCount >= 4 ? 10 : 0;
      this.comboBonusCoins = rallyBonus;
      this.stats.coins += baseCoins + rallyBonus;
      this.lastMatchCoins += baseCoins + rallyBonus;
      persistSavedStats(this.stats);
      this.goalCallout = this.isOvertime
        ? 'گل طلایی!'
        : scoringBall.fire && rallyBonus > 0
          ? `گل آتشین · کمبو +${rallyBonus}!`
          : scoringBall.fire
            ? 'شوت رعدآسا!'
            : rallyBonus > 0
              ? `کمبو رالی +${rallyBonus} سکه!`
              : 'گل فوق‌العاده!';
    } else {
      this.p2Score++;
      this.p1GoalFlash = 1.0;
      if (this.mode === 'survival') {
        this.survivalLives = Math.max(0, this.survivalLives - 1);
        this.goalCallout = this.survivalLives > 0 ? `${this.survivalLives} جان باقی‌مانده!` : 'پایان بقا!';
      } else {
        this.goalCallout = this.mode === '2p' ? 'تور لرزید — بازیکن ۲!' : 'نوبت جبران توئه!';
      }
    }

    this.lastScorer = scorer;
    this.shakeIntensity = 0.92;
    this.crowdExcitement = 1.0;
    this.sound.playGoal(scorer === 'p1');
    this.haptic(45);

    this.spawnGoalFireworks(scoringBall.pos.x, scoringBall.pos.z);

    this.phase = 'goal';
    this.goalPauseTimer = 1.6;
    this.emitSnapshot(true);
  }

  private checkVictoryAfterGoal(): boolean {
    if (this.mode === 'survival') {
      if (this.survivalLives <= 0) {
        this.finishMatch('p1');
        return true;
      }
      return false;
    }
    if (this.isOvertime || this.p1Score >= this.targetScore || this.p2Score >= this.targetScore) {
      this.finishMatch(this.p1Score > this.p2Score ? 'p1' : 'p2');
      return true;
    }
    return false;
  }

  private finishMatch(winner: 'p1' | 'p2' | 'draw'): void {
    this.phase = 'gameover';
    this.winner = winner;

    const streakMult = winner === 'p1' ? Math.min(2.5, 1 + this.stats.streak * 0.25) : 1;
    if (this.mode === 'cup' && winner === 'p1' && this.cupRound >= 2) {
      this.cupCompleted = true;
      this.stats.cupsWon++;
      this.advanceMission('win_cup', 1);
      const jackpot = 320;
      const xpGain = 220;
      this.stats.coins += jackpot;
      this.stats.xp += xpGain;
      this.lastMatchCoins += jackpot;
      this.lastMatchXp = xpGain;
      this.sound.playCupFanfare();
      this.sound.playGoal(true);
    } else {
      this.sound.playVictory(this.mode === 'survival' ? true : winner === 'p1');
      const rawBonus =
        this.mode === 'survival' ? 45 : this.mode === 'cup' && winner === 'p1' ? 115 : winner === 'p1' ? 80 : 35;
      const matchBonus = Math.round(rawBonus * streakMult);
      const xpGain = winner === 'p1' ? 75 : this.mode === 'survival' ? 50 : 30;
      this.stats.coins += matchBonus;
      this.stats.xp += xpGain;
      this.lastMatchCoins += matchBonus;
      this.lastMatchXp = xpGain;
    }

    this.lastMatchMmrDelta = 0;
    if (this.mode === '1p' || this.mode === 'cup') {
      if (winner === 'p1') {
        const diffBonus = this.difficulty === 'legend' ? 26 : this.difficulty === 'pro' ? 18 : 12;
        const cupBonus = this.cupCompleted ? 18 : 0;
        const delta = diffBonus + cupBonus;
        this.stats.mmr = Math.max(0, Math.min(5000, this.stats.mmr + delta));
        this.lastMatchMmrDelta = delta;
        this.stats.wins++;
        this.stats.streak++;
        if (this.stats.streak > this.stats.bestStreak) {
          this.stats.bestStreak = this.stats.streak;
          this.newRecord = true;
        }
      } else if (winner === 'p2') {
        const lossDelta = this.difficulty === 'legend' ? -6 : this.difficulty === 'pro' ? -10 : -14;
        this.stats.mmr = Math.max(0, Math.min(5000, this.stats.mmr + lossDelta));
        this.lastMatchMmrDelta = lossDelta;
        this.stats.losses++;
        this.stats.streak = 0;
      }
    } else if (this.mode === 'survival' && this.survivalHits >= 8) {
      const survDelta = Math.min(18, Math.floor(this.survivalHits / 6) * 4);
      if (survDelta > 0) {
        this.stats.mmr = Math.max(0, Math.min(5000, this.stats.mmr + survDelta));
        this.lastMatchMmrDelta = survDelta;
      }
    }
    persistSavedStats(this.stats);
    this.syncLeaderboard();
    this.emitSnapshot(true);
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vel.y -= 9.8 * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.08) {
        p.pos.y = 0.08;
        p.vel.y *= -0.4;
      }
      const s = p.size * (p.life / p.maxLife);
      _dummy.position.copy(p.pos);
      _dummy.rotation.set(this.elapsed * 5 + i, this.elapsed * 4, 0);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private updateVisuals(dt: number): void {
    const syncStriker = (s: StrikerState) => {
      s.visual.root.position.set(s.pos.x, 0, s.pos.z);
      const scaleTarget = s.megaTimer > 0 ? ARENA.PADDLE_MEGA_RADIUS / ARENA.PADDLE_RADIUS : 1;
      const nextScale = THREE.MathUtils.damp(s.visual.body.scale.x, scaleTarget, 10, dt);
      s.visual.body.scale.set(nextScale, 1, nextScale);
      s.visual.shadow.scale.set(nextScale, nextScale, 1);

      // Lean body physically into movement + torso twist + flowing cape drag!
      s.visual.body.rotation.z = THREE.MathUtils.damp(s.visual.body.rotation.z, -s.vel.x * 0.015, 12, dt);
      s.visual.body.rotation.x = THREE.MathUtils.damp(s.visual.body.rotation.x, s.vel.z * 0.012, 12, dt);
      const speedMag = Math.hypot(s.vel.x, s.vel.z);
      const forwardSign = s.team === 'p1' ? -1 : 1;
      s.visual.cape.rotation.x = THREE.MathUtils.damp(
        s.visual.cape.rotation.x,
        -forwardSign * (0.12 + Math.min(0.85, speedMag * 0.045) + Math.sin(this.elapsed * 9) * 0.06),
        10,
        dt,
      );
      s.visual.torsoGroup.rotation.y = THREE.MathUtils.damp(
        s.visual.torsoGroup.rotation.y,
        THREE.MathUtils.clamp(-s.vel.x * 0.025, -0.35, 0.35),
        12,
        dt,
      );

      // Athlete hover bob & heroic arm swing on hit!
      s.visual.athlete.position.y = 0.2 + Math.sin(this.elapsed * 5.2 + (s.team === 'p1' ? 0 : 1.7)) * 0.045;
      const swingTarget = s.swingTimer > 0 ? (s.team === 'p1' ? -0.48 : 0.48) : 0;
      s.visual.arms.rotation.x = THREE.MathUtils.damp(s.visual.arms.rotation.x, swingTarget, 18, dt);

      s.visual.coreMat.emissiveIntensity = 1.9 + s.hitFlash * 2.5;
      s.visual.ringMat.emissiveIntensity = 1.5 + (s.dashTimer > 0 ? 3.2 : s.hitFlash * 1.8);
      s.visual.bumperMat.emissiveIntensity = 0.8 + s.hitFlash * 2.4;
      s.visual.thrusterMat.opacity = THREE.MathUtils.clamp(0.35 + speedMag * 0.045, 0.35, 1);
      const thrusterStretch = THREE.MathUtils.clamp(0.85 + speedMag * 0.055 + (s.dashTimer > 0 ? 0.9 : 0), 0.85, 2.2);
      for (const cone of s.visual.thrusterCones) {
        cone.scale.y = THREE.MathUtils.damp(cone.scale.y, thrusterStretch, 14, dt);
      }

      // Aiming laser activates when Fire, Super, or Curve shot is ready!
      s.visual.aimLaser.visible =
        this.phase === 'playing' && (s.fireReady || s.superCharge >= 100 || s.superActive || s.curveTimer > 0);
      if (s.visual.aimLaser.visible) {
        const lMat = s.visual.aimLaser.material as THREE.MeshBasicMaterial;
        lMat.color.setHex(s.superCharge >= 100 || s.superActive ? 0xfacc15 : s.curveTimer > 0 ? 0xf43f5e : 0xff5a1f);
        lMat.opacity = 0.22 + Math.sin(this.elapsed * 14) * 0.12;
      }

      s.visual.fireHalo.visible = s.fireReady || s.superCharge >= 100 || s.superActive;
      if (s.visual.fireHalo.visible) {
        s.visual.fireHalo.rotation.z += dt * (s.superActive ? 8.5 : 4.5);
        const pulse = 1 + Math.sin(this.elapsed * (s.superCharge >= 100 ? 16 : 12)) * 0.09;
        s.visual.fireHalo.scale.set(pulse, pulse, 1);
      }
      s.visual.megaScaleRing.visible = s.megaTimer > 0;
      s.visual.iceCage.visible = s.frozenTimer > 0;
      if (s.frozenTimer > 0) s.visual.iceCage.rotation.y += dt * 0.8;
    };
    syncStriker(this.p1);
    syncStriker(this.p2);

    // Sync hexagonal goal shield walls
    this.p1WallMesh.visible = this.p1.wallTimer > 0;
    this.p2WallMesh.visible = this.p2.wallTimer > 0;

    // Scroll animated LED stadium sponsor boards & pulse magma lava moat!
    this.stadium.ledBoardTex.offset.x = (this.stadium.ledBoardTex.offset.x + dt * 0.12) % 1;
    if (this.envLavaMat) {
      this.envLavaMat.opacity = 0.78 + Math.sin(this.elapsed * 2.4) * 0.18;
    }

    // Update 3D Shockwave Rings
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.age += dt;
      const t = sw.age / sw.duration;
      if (t >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 3);
      const sc = 0.4 + ease * sw.maxScale;
      sw.mesh.scale.set(sc, sc, 1);
      sw.mat.opacity = (1 - t) * 0.85;
    }

    this.trailTimer += dt;
    const emitTrail = this.trailTimer > (this.isSoftwareGl ? 0.09 : this.isMobile || this.perfTierDown ? 0.05 : 0.022);
    if (emitTrail) this.trailTimer = 0;

    const activeBallId = this.getActiveBallId();
    const activeTrailId = this.getActiveTrailId();
    const ballSkin = SHOP_BALLS.find((bs) => bs.id === activeBallId) ?? SHOP_BALLS[0];
    const trailSkin = SHOP_TRAILS.find((tr) => tr.id === activeTrailId) ?? SHOP_TRAILS[0];
    for (const b of this.balls) {
      b.visual.root.position.set(b.pos.x, 0, b.pos.z);
      const spd = Math.hypot(b.vel.x, b.vel.z);
      b.visual.core.rotation.x += b.vel.z * dt * 1.1;
      b.visual.core.rotation.z -= b.vel.x * dt * 1.1;
      if (b.visual.coreMat.map) b.visual.coreMat.map.offset.x += dt * (b.fire ? 0.95 : 0.38);

      const iceActive = this.p1.frozenTimer > 0 || this.p2.frozenTimer > 0;
      const activeColorHex = b.fire ? ballSkin.fireHex : iceActive ? 0x67e8f9 : ballSkin.emissiveHex;
      b.visual.coreMat.emissive.setHex(activeColorHex);
      b.visual.coreMat.emissiveIntensity = b.fire ? 2.9 : 2.05;
      b.visual.auraMat.color.setHex(activeColorHex);
      b.visual.auraMat.opacity = b.fire ? 0.38 + Math.sin(this.elapsed * 18) * 0.08 : 0.26 + Math.sin(this.elapsed * 5) * 0.04;
      b.visual.glowFloorMat.color.setHex(activeColorHex);
      b.visual.glowFloorMat.opacity = b.fire
        ? 0.78 + Math.sin(this.elapsed * 16) * 0.1
        : (ballSkin.rarity === 'legendary' ? 0.68 : ballSkin.rarity === 'epic' ? 0.58 : 0.48) +
          Math.sin(this.elapsed * 4) * 0.05;
      if (!this.useLowPerfVisuals) {
        b.visual.light.color.setHex(b.fire ? ballSkin.fireHex : ballSkin.emissiveHex);
        b.visual.light.intensity = b.fire ? 12.5 : 9.0;
      }

      b.visual.ringA.rotation.y += dt * (b.fire ? 11 : 4.5);
      b.visual.ringA.rotation.x += dt * 2.2;
      b.visual.ringB.rotation.z -= dt * (b.fire ? 9 : 3.6);

      // Update tapering 3D comet velocity ribbon trail using equipped TrailFX!
      const hist = b.trailHistory;
      for (let i = TRAIL_SEGMENTS - 1; i > 0; i--) {
        hist[i * 2] = hist[(i - 1) * 2];
        hist[i * 2 + 1] = hist[(i - 1) * 2 + 1];
      }
      hist[0] = b.pos.x;
      hist[1] = b.pos.z;
      const posAttr = b.trailGeo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const baseWidth = b.fire ? 0.64 : Math.min(0.46, 0.18 + spd * 0.011);
      for (let i = 0; i < TRAIL_SEGMENTS; i++) {
        const px = hist[i * 2];
        const pz = hist[i * 2 + 1];
        const nextIdx = Math.min(TRAIL_SEGMENTS - 1, i + 1);
        const prevIdx = Math.max(0, i - 1);
        const tx = hist[prevIdx * 2] - hist[nextIdx * 2];
        const tz = hist[prevIdx * 2 + 1] - hist[nextIdx * 2 + 1];
        const tLen = Math.hypot(tx, tz) || 1;
        const nx = -tz / tLen;
        const nz = tx / tLen;
        const taper = (1 - i / (TRAIL_SEGMENTS - 1)) * baseWidth;
        const yH = ARENA.BALL_RADIUS + 0.06;
        const vi = i * 6;
        arr[vi] = px + nx * taper;
        arr[vi + 1] = yH;
        arr[vi + 2] = pz + nz * taper;
        arr[vi + 3] = px - nx * taper;
        arr[vi + 4] = yH;
        arr[vi + 5] = pz - nz * taper;
      }
      posAttr.needsUpdate = true;
      b.trailMat.color.setHex(
        this.slowMoTimer > 0 ? 0x818cf8 : b.fire ? trailSkin.fireHex : trailSkin.normalHex,
      );
      b.trailMat.opacity = spd > 3.5 ? (b.fire ? 0.72 : 0.42) : 0;

      if (emitTrail && spd > 4.5) {
        this.burstParticles(
          b.pos.x,
          ARENA.BALL_RADIUS + 0.04,
          b.pos.z,
          b.fire ? trailSkin.fireHex : trailSkin.normalHex,
          b.fire ? 2 : 1,
          b.fire ? 3.2 : 1.2,
          1.0,
        );
      }
    }

    // Animate sweeping stadium sky searchlights & holographic center halo!
    const fever = this.phase === 'playing' && (this.isOvertime || (this.mode !== 'survival' && this.timeRemaining <= 20));
    const beamSpeed = this.phase === 'goal' ? 3.8 : fever ? 1.9 : 0.55;
    for (let i = 0; i < this.stadium.skyBeams.length; i++) {
      const bm = this.stadium.skyBeams[i];
      bm.rotation.x = Math.sin(this.elapsed * beamSpeed + i * 1.6) * 0.48;
      bm.rotation.z = Math.cos(this.elapsed * beamSpeed * 0.8 + i * 2.1) * 0.44;
    }
    this.stadium.centerHalo.rotation.z += dt * (fever ? 1.2 : 0.3);
    const haloMat = this.stadium.centerHalo.material as THREE.MeshBasicMaterial;
    haloMat.opacity = (fever || this.phase === 'goal' ? 0.65 : 0.36) + Math.sin(this.elapsed * 4) * 0.12;

    this.p1GoalFlash = Math.max(0, this.p1GoalFlash - dt * 1.6);
    this.p2GoalFlash = Math.max(0, this.p2GoalFlash - dt * 1.6);
    this.stadium.p1GoalBars.opacity = 0.44 + this.p1GoalFlash * 0.56;
    this.stadium.p2GoalBars.opacity = 0.44 + this.p2GoalFlash * 0.56;
    for (let i = 0; i < 4; i++) {
      this.cornerFlash[i] = Math.max(0, this.cornerFlash[i] - dt * 3.5);
      this.stadium.cornerBumperMats[i].emissiveIntensity = 1.2 + this.cornerFlash[i] * 3.8;
    }

    // Animated two-part human spectators bouncing together (throttled on mobile for 60fps!)
    if (!this.useLowPerfVisuals || this.frameCounter % 2 === 0) {
      const count = this.stadium.crowdBodies.count;
      for (let i = 0; i < count; i++) {
        this.stadium.crowdBodies.getMatrixAt(i, _mat4);
        this.stadium.crowdHeads.getMatrixAt(i, _headMat4);
        const bounce =
          Math.abs(Math.sin(this.elapsed * (2.6 + this.crowdExcitement * 5.2) + this.stadium.crowdPhase[i])) *
          (0.08 + this.crowdExcitement * 0.46);
        const baseY = this.stadium.crowdBaseY[i];
        _mat4.elements[13] = baseY + bounce;
        _headMat4.elements[13] = baseY + 0.42 + bounce;
        this.stadium.crowdBodies.setMatrixAt(i, _mat4);
        this.stadium.crowdHeads.setMatrixAt(i, _headMat4);
      }
      this.stadium.crowdBodies.instanceMatrix.needsUpdate = true;
      this.stadium.crowdHeads.instanceMatrix.needsUpdate = true;
    }
    this.stadium.dustMotes.rotation.y += dt * 0.03;
  }

  private updateCamera(dt: number): void {
    const primaryBall = this.balls[0];
    const bx = primaryBall ? primaryBall.pos.x : 0;
    const bz = primaryBall ? primaryBall.pos.z : 0;
    const ballSpd = primaryBall ? Math.hypot(primaryBall.vel.x, primaryBall.vel.z) : 0;

    // Landscape console framing: fit full pitch cleanly across 16:9 / 20:9 mobile screens + split-stage showroom offset
    const aspect = Math.max(this.camera.aspect, 0.38);
    const isPortrait = aspect < 1.05;
    const widthFitBoost = aspect < 1.3 ? Math.min(2.35, 1.3 / aspect) : 1.0;

    if (this.phase === 'menu' && this.shopFocus === 'skin') {
      // Split-stage 3D Hero Turntable: shift model to left-center (~27% from left) so right-side locker never covers it!
      const ang = this.elapsed * (this.shopDragging ? 0 : 0.42) + this.shopOrbitOffset;
      const dist = isPortrait ? 5.2 : 4.55;
      const camX = this.p1.pos.x + Math.sin(ang) * dist;
      const camZ = this.p1.pos.z + Math.cos(ang) * dist;
      const rightOffset = isPortrait ? 0 : 1.42;
      const rx = Math.cos(ang) * rightOffset;
      const rz = -Math.sin(ang) * rightOffset;
      _targetCamPos.set(camX + rx * 0.45, isPortrait ? 2.55 : 2.1, camZ + rz * 0.45);
      _targetLook.set(this.p1.pos.x + rx, isPortrait ? 0.15 : 0.72, this.p1.pos.z + rz);
    } else if (this.phase === 'menu' && (this.shopFocus === 'ball' || this.shopFocus === 'fx')) {
      // Split-stage 3D Energy Ball Turntable framed cleanly on the left stage!
      const ang = this.elapsed * (this.shopDragging ? 0 : 0.68) + this.shopOrbitOffset;
      const dist = isPortrait ? 4.3 : 3.7;
      const rightOffset = isPortrait ? 0 : 1.15;
      const rx = Math.cos(ang) * rightOffset;
      const rz = -Math.sin(ang) * rightOffset;
      _targetCamPos.set(bx + Math.sin(ang) * dist + rx * 0.42, isPortrait ? 2.2 : 1.75, bz + Math.cos(ang) * dist + rz * 0.42);
      _targetLook.set(bx + rx, isPortrait ? -0.05 : 0.35, bz + rz);
    } else if (this.phase === 'menu' && this.shopFocus === 'arena') {
      // Wide stadium flyover shifted left-center to preview the arena beside the locker drawer
      const ang = Math.sin(this.elapsed * 0.25) * 0.55 + this.shopOrbitOffset * 0.5;
      const r = isPortrait ? 24 : 20.5;
      const h = isPortrait ? 15.5 : 11.2;
      const rightOffset = isPortrait ? 0 : 4.2;
      _targetCamPos.set(Math.sin(ang) * r + rightOffset * 0.35, h, Math.cos(ang) * r);
      _targetLook.set(rightOffset, 0.2, 0);
    } else if (this.phase === 'goal' && this.scoredBall) {
      // Dramatic cinematic zoom toward the scoring goal net!
      const sb = this.scoredBall;
      const sideSign = this.lastScorer === 'p2' ? -1 : 1;
      _targetCamPos.set(sb.pos.x * 0.5 + 6.5, 6.2, sb.pos.z + sideSign * 7.8);
      _targetLook.set(sb.pos.x * 0.6, 0.7, sb.pos.z);
    } else if (this.phase === 'menu') {
      const angle = Math.sin(this.elapsed * 0.24) * (isPortrait ? 0.38 : 0.62) + this.shopOrbitOffset * 0.35;
      const r = isPortrait ? 20 * Math.min(1.55, 0.92 + widthFitBoost * 0.32) : 18.8;
      const h = isPortrait ? 12.2 * 1.45 : 10.6 + Math.sin(this.elapsed * 0.4) * 1.1;
      _targetCamPos.set(Math.sin(angle) * r, h, Math.cos(angle) * r);
      _targetLook.set(bx * 0.2, isPortrait ? -1.4 : 0.3, bz * 0.2);
    } else if (this.mode === 'online' && this.onlineRole === 'p2') {
      // Flip camera cleanly so Online Guest (P2) ALSO plays from the bottom half!
      const pullY = isPortrait ? 21.5 + (widthFitBoost - 1) * 11.5 : 16.0;
      const pullZ = isPortrait ? -(18.5 + (widthFitBoost - 1) * 8.2) : -22.8;
      _targetCamPos.set(bx * 0.18, pullY, pullZ + bz * 0.08);
      _targetLook.set(bx * 0.16, 0.1, bz * 0.16);
    } else if (this.cameraPreset === 'overhead') {
      _targetCamPos.set(0, 29.5 * (isPortrait ? Math.max(1.0, widthFitBoost * 0.72) : 0.96), isPortrait ? 3.5 : 3.2);
      _targetLook.set(0, 0, 0.15);
    } else if (this.cameraPreset === 'behind') {
      const bxScale = isPortrait ? 0.25 : 0.48;
      _targetCamPos.set(this.p1.pos.x * bxScale, isPortrait ? 13.5 : 7.8, ARENA.HALF_L + (isPortrait ? 14.5 : 9.8));
      _targetLook.set(bx * 0.28, 0.3, bz * 0.28 - 2.0);
    } else {
      if (isPortrait) {
        const pullY = 21.5 + (widthFitBoost - 1) * 11.5;
        const pullZ = 18.5 + (widthFitBoost - 1) * 8.2;
        _targetCamPos.set(bx * 0.14, pullY, pullZ + bz * 0.08);
        _targetLook.set(bx * 0.12, 0.1, bz * 0.18 + 0.5);
      } else {
        // Console landscape broadcast: slightly pulled back for full visibility on 16:9 / 20:9 phones
        _targetCamPos.set(bx * 0.28, 16.2, 23.0 + bz * 0.12);
        _targetLook.set(bx * 0.22, 0.15, bz * 0.22);
      }
    }

    const dampK = this.isSoftwareGl ? 10 : 5.6;
    this.camCurrentPos.x = THREE.MathUtils.damp(this.camCurrentPos.x, _targetCamPos.x, dampK, dt);
    this.camCurrentPos.y = THREE.MathUtils.damp(this.camCurrentPos.y, _targetCamPos.y, dampK, dt);
    this.camCurrentPos.z = THREE.MathUtils.damp(this.camCurrentPos.z, _targetCamPos.z, dampK, dt);
    this.camCurrentLook.x = THREE.MathUtils.damp(this.camCurrentLook.x, _targetLook.x, dampK * 1.2, dt);
    this.camCurrentLook.y = THREE.MathUtils.damp(this.camCurrentLook.y, _targetLook.y, dampK * 1.2, dt);
    this.camCurrentLook.z = THREE.MathUtils.damp(this.camCurrentLook.z, _targetLook.z, dampK * 1.2, dt);

    const baseFov = isPortrait ? Math.min(58, 46 + (1.05 - aspect) * 18) : aspect > 1.85 ? 43 : 45;
    const targetFov =
      this.phase === 'menu' ? baseFov - 1 : this.slowMoTimer > 0 ? baseFov - 4 : baseFov + Math.max(0, (ballSpd - 20) * 0.22);
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 6, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.005) {
      sx = (Math.random() - 0.5) * this.shakeIntensity;
      sy = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-8.5 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(this.camCurrentPos.x + sx, this.camCurrentPos.y + sy, this.camCurrentPos.z);
    this.camera.lookAt(this.camCurrentLook);
  }

  private emitSnapshot(force: boolean): void {
    if (this.disposed && !force) return;
    let maxBallSpeed = 0;
    for (const b of this.balls) {
      const s = Math.hypot(b.vel.x, b.vel.z);
      if (s > maxBallSpeed) maxBallSpeed = s;
    }

    this.onSnapshot({
      phase: this.phase,
      mode: this.mode,
      difficulty: this.difficulty,
      cameraPreset: this.cameraPreset,
      targetScore: this.targetScore,
      p1Score: this.p1Score,
      p2Score: this.p2Score,
      timeRemaining: Math.max(0, Math.ceil(this.timeRemaining)),
      isOvertime: this.isOvertime,
      countdownValue: Math.max(1, Math.ceil(this.countdownTimer)),
      lastScorer: this.lastScorer,
      winner: this.winner,
      ballSpeedKmh: Math.round(maxBallSpeed * 4.4),
      rallyCount: this.rallyCount,
      survivalHits: this.survivalHits,
      survivalLives: this.survivalLives,
      cupRound: this.cupRound,
      cupCompleted: this.cupCompleted,
      p1DashReady: Math.max(0, Math.min(1, 1 - this.p1.dashCooldown / ARENA.DASH_COOLDOWN)),
      p2DashReady: Math.max(0, Math.min(1, 1 - this.p2.dashCooldown / ARENA.DASH_COOLDOWN)),
      p1Super: Math.round(this.p1.superCharge),
      p2Super: Math.round(this.p2.superCharge),
      p1SuperActive: this.p1.superActive,
      p2SuperActive: this.p2.superActive,
      p1Frozen: this.p1.frozenTimer > 0,
      p2Frozen: this.p2.frozenTimer > 0,
      p1FireReady: this.p1.fireReady,
      p2FireReady: this.p2.fireReady,
      p1MegaTimer: this.p1.megaTimer,
      p2MegaTimer: this.p2.megaTimer,
      p1WallTimer: this.p1.wallTimer,
      p2WallTimer: this.p2.wallTimer,
      p1SpeedTimer: this.p1.speedTimer,
      p2SpeedTimer: this.p2.speedTimer,
      p1CurveTimer: this.p1.curveTimer,
      p2CurveTimer: this.p2.curveTimer,
      slowMoTimer: this.slowMoTimer,
      goalCallout: this.goalCallout,
      comboBonusCoins: this.comboBonusCoins,
      newRecord: this.newRecord,
      banner: this.banner,
      audioMode: this.sound.getAudioMode(),
      sfxEnabled: this.sound.isSfxOn(),
      matchFastestKmh: this.matchFastestKmh,
      lastMatchCoins: this.lastMatchCoins,
      lastMatchXp: this.lastMatchXp,
      lastMatchMmrDelta: this.lastMatchMmrDelta,
      unclaimedMissions: countUnclaimedMissions(this.stats),
      onlineRole: this.onlineRole,
      onlineOpponentName: this.onlineOpponentName,
      onlinePingMs: this.onlinePingMs,
      onlineEmote: this.onlineEmote,
      feverMode:
        this.phase === 'playing' &&
        (this.isOvertime || (this.mode !== 'survival' && this.timeRemaining <= 20)),
      stats: {
        ...this.stats,
        unlockedArenas: [...this.stats.unlockedArenas],
        unlockedSkins: [...this.stats.unlockedSkins],
        unlockedBalls: [...this.stats.unlockedBalls],
        unlockedTrails: [...this.stats.unlockedTrails],
        unlockedGoalFx: [...this.stats.unlockedGoalFx],
        upgrades: { ...this.stats.upgrades },
        missionProgress: { ...this.stats.missionProgress },
        missionClaimed: [...this.stats.missionClaimed],
      },
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointercancel', this.handlePointerUp);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.sound.dispose();
    this.envDispose();
    this.envTarget.dispose();
    this.shadowTex.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
