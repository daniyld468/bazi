import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BallVisual,
  buildEnvironment,
  buildPowerUpMesh,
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
  CameraPreset,
  Difficulty,
  GameMode,
  GamePhase,
  GameSnapshot,
  loadSavedStats,
  persistSavedStats,
  POWERUP_META,
  PowerUpType,
  SavedStats,
  SHOP_ARENAS,
  SHOP_BALLS,
  SHOP_SKINS,
  StrikerSkinId,
} from './types';

interface BallEntity {
  id: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  spin: number;
  fire: boolean;
  lastHitter: 'p1' | 'p2' | null;
  stuckTimer: number;
  visual: BallVisual;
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
  fireReady: boolean;
  hitFlash: number;
  swingTimer: number;
  visual: StrikerVisual;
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
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private maxAnisotropy: number;

  private envTarget: THREE.WebGLRenderTarget;
  private envGroup: THREE.Group;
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

  // Game state
  private phase: GamePhase = 'menu';
  private mode: GameMode = '1p';
  private difficulty: Difficulty = 'pro';
  private cameraPreset: CameraPreset = 'broadcast';
  private targetScore = 5;
  private p1Score = 0;
  private p2Score = 0;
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
  private banner: ActivePowerUpBanner | null = null;
  private bannerTimer = 0;
  private bannerId = 1;
  private stats: SavedStats;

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

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8);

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

    // Balanced 3-point warm/cool lighting rig
    const hemi = new THREE.HemisphereLight(0xaad8ff, 0x5c3c2a, 0.9);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe6bd, 2.3);
    keyLight.position.set(14, 24, 14);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -16;
      keyLight.shadow.camera.right = 16;
      keyLight.shadow.camera.top = 20;
      keyLight.shadow.camera.bottom = -20;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 65;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.03;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rimLight.position.set(-16, 12, 18);
    this.scene.add(rimLight);

    const sunsetBack = new THREE.DirectionalLight(0xf97316, 1.05);
    sunsetBack.position.set(0, 8, -28);
    this.scene.add(sunsetBack);

    this.shadowTex = makeSharedShadowTexture();

    // Build initial Arena Environment & Stadium
    const envBuilt = buildEnvironment(this.stats.equippedArena, this.maxAnisotropy);
    this.envGroup = envBuilt.root;
    this.envDispose = envBuilt.dispose;
    this.scene.add(this.envGroup);

    this.stadium = buildStadium(this.stats.equippedArena, this.maxAnisotropy, this.isSoftwareGl);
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
    const visual = buildStriker(team, skinId, teamHex, this.shadowTex, this.isSoftwareGl);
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

    const envBuilt = buildEnvironment(arenaId, this.maxAnisotropy);
    this.envGroup = envBuilt.root;
    this.envDispose = envBuilt.dispose;
    this.scene.add(this.envGroup);

    this.stadium = buildStadium(arenaId, this.maxAnisotropy, this.isSoftwareGl);
    this.scene.add(this.stadium.root);

    this.rebuildStrikers();
  }

  private rebuildStrikers(): void {
    const arena = SHOP_ARENAS.find((a) => a.id === this.stats.equippedArena) ?? SHOP_ARENAS[0];
    const p1Pos = this.p1.pos.clone();
    const p2Pos = this.p2.pos.clone();
    this.scene.remove(this.p1.visual.root);
    this.scene.remove(this.p2.visual.root);

    this.p1.visual = buildStriker('p1', this.stats.equippedSkin, arena.p1Accent, this.shadowTex, this.isSoftwareGl);
    this.p1.visual.root.position.copy(p1Pos);
    this.scene.add(this.p1.visual.root);

    this.p2.visual = buildStriker('p2', 'striker', arena.p2Accent, this.shadowTex, this.isSoftwareGl);
    this.p2.visual.root.position.copy(p2Pos);
    this.scene.add(this.p2.visual.root);
  }

  private rebuildBallsVisuals(): void {
    for (const b of this.balls) {
      this.scene.remove(b.visual.root);
      b.visual = buildSolarBall(this.stats.equippedBall, this.maxAnisotropy, this.shadowTex, this.isSoftwareGl);
      b.visual.root.position.set(b.pos.x, 0, b.pos.z);
      this.scene.add(b.visual.root);
    }
  }

  private spawnBall(x: number, z: number, vx: number, vz: number, fire: boolean): BallEntity {
    const visual = buildSolarBall(this.stats.equippedBall, this.maxAnisotropy, this.shadowTex, this.isSoftwareGl);
    visual.root.position.set(x, 0, z);
    this.scene.add(visual.root);
    const ball: BallEntity = {
      id: this.nextBallId++,
      pos: new THREE.Vector3(x, 0, z),
      vel: new THREE.Vector3(vx, 0, vz),
      spin: 0,
      fire,
      lastHitter: null,
      stuckTimer: 0,
      visual,
    };
    this.balls.push(ball);
    return ball;
  }

  private clearBalls(): void {
    for (const b of this.balls) {
      this.scene.remove(b.visual.root);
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
      this.balls.length >= 2 ? ['fire', 'ice', 'mega'] : ['fire', 'ice', 'mega', 'multiball'];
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
    this.burstParticles(x, 0.8, z, POWERUP_META[type].colorHex, 14, 5.5);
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

  public buyOrEquipArena(id: ArenaId): boolean {
    this.sound.unlock();
    const item = SHOP_ARENAS.find((a) => a.id === id);
    if (!item) return false;
    if (this.stats.unlockedArenas.includes(id)) {
      this.sound.playClick();
      this.stats.equippedArena = id;
      persistSavedStats(this.stats);
      this.rebuildArenaVisuals(id);
      this.emitSnapshot(true);
      return true;
    }
    if (this.stats.coins < item.price) return false;
    this.stats.coins -= item.price;
    this.stats.unlockedArenas.push(id);
    this.stats.equippedArena = id;
    persistSavedStats(this.stats);
    this.sound.playCoin();
    this.rebuildArenaVisuals(id);
    this.emitSnapshot(true);
    return true;
  }

  public buyOrEquipSkin(id: StrikerSkinId): boolean {
    this.sound.unlock();
    const item = SHOP_SKINS.find((s) => s.id === id);
    if (!item) return false;
    if (this.stats.unlockedSkins.includes(id)) {
      this.sound.playClick();
      this.stats.equippedSkin = id;
      persistSavedStats(this.stats);
      this.rebuildStrikers();
      this.emitSnapshot(true);
      return true;
    }
    if (this.stats.coins < item.price) return false;
    this.stats.coins -= item.price;
    this.stats.unlockedSkins.push(id);
    this.stats.equippedSkin = id;
    persistSavedStats(this.stats);
    this.sound.playCoin();
    this.rebuildStrikers();
    this.emitSnapshot(true);
    return true;
  }

  public buyOrEquipBall(id: BallSkinId): boolean {
    this.sound.unlock();
    const item = SHOP_BALLS.find((b) => b.id === id);
    if (!item) return false;
    if (this.stats.unlockedBalls.includes(id)) {
      this.sound.playClick();
      this.stats.equippedBall = id;
      persistSavedStats(this.stats);
      this.rebuildBallsVisuals();
      this.emitSnapshot(true);
      return true;
    }
    if (this.stats.coins < item.price) return false;
    this.stats.coins -= item.price;
    this.stats.unlockedBalls.push(id);
    this.stats.equippedBall = id;
    persistSavedStats(this.stats);
    this.sound.playCoin();
    this.rebuildBallsVisuals();
    this.emitSnapshot(true);
    return true;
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

  public startMatch(modeOverride?: GameMode): void {
    this.sound.unlock();
    this.sound.playClick();
    if (modeOverride) {
      this.mode = modeOverride;
      if (modeOverride === '2p') this.cameraPreset = 'overhead';
    }
    this.p1Score = 0;
    this.p2Score = 0;
    this.timeRemaining = ARENA.MATCH_SECONDS;
    this.isOvertime = false;
    this.lastScorer = null;
    this.winner = null;
    this.rallyCount = 0;
    this.matchFastestKmh = 0;
    this.lastMatchCoins = 0;
    this.banner = null;
    this.bannerTimer = 0;
    this.powerUpSpawnTimer = 5.0;
    this.clearPowerUps();
    this.resetRound(Math.random() > 0.5 ? 'p1' : 'p2');
    this.phase = 'countdown';
    this.countdownTimer = 2.6;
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
    this.sound.playDash();
    this.burstParticles(s.pos.x, 0.35, s.pos.z, team === 'p1' ? 0x22d3ee : 0xf59e0b, 14, 7.5, 1.8);
  }

  private resetRound(serveToward: 'p1' | 'p2' | null): void {
    this.clearBalls();
    this.p1.pos.set(0, 0, ARENA.HALF_L - 2.6);
    this.p1.prevPos.copy(this.p1.pos);
    this.p1.vel.set(0, 0, 0);
    this.p1.frozenTimer = 0;
    this.p1.dashTimer = 0;
    this.p1.megaTimer = 0;
    this.p1.fireReady = false;
    this.p1.radius = ARENA.PADDLE_RADIUS;

    this.p2.pos.set(0, 0, -ARENA.HALF_L + 2.6);
    this.p2.prevPos.copy(this.p2.pos);
    this.p2.vel.set(0, 0, 0);
    this.p2.frozenTimer = 0;
    this.p2.dashTimer = 0;
    this.p2.megaTimer = 0;
    this.p2.fireReady = false;
    this.p2.radius = ARENA.PADDLE_RADIUS;

    this.rallyCount = 0;
    this.goalLocked = false;
    this.scoredBall = null;
    this.hitStopTimer = 0;
    const vx = (Math.random() - 0.5) * 7.5;
    const dir = serveToward === 'p1' ? 1 : serveToward === 'p2' ? -1 : Math.random() > 0.5 ? 1 : -1;
    const vz = dir * (this.phase === 'menu' ? 13.5 : 10.5);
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
    } else if (e.code === 'Space' || e.code === 'ShiftLeft') {
      this.triggerDash('p1');
    } else if (this.mode === '2p' && (e.code === 'Enter' || e.code === 'ShiftRight' || e.code === 'Slash')) {
      this.triggerDash('p2');
    } else if (this.mode === '1p' && e.code === 'ShiftRight') {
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

  private handlePointerDown = (e: PointerEvent) => {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    const pt = this.raycastToPitch(e.clientX, e.clientY);
    if (!pt) return;
    const team: 'p1' | 'p2' = this.mode === '2p' && pt.z < 0 ? 'p2' : 'p1';
    this.pointerTargets.set(e.pointerId, { team, x: pt.x, z: pt.z });
    if (team === 'p1') {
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
    if (this.phase !== 'playing') return;
    const pt = this.raycastToPitch(e.clientX, e.clientY);
    if (!pt) return;
    if (e.pointerType === 'mouse' && this.mode === '1p') {
      this.pointerTargets.set(e.pointerId, { team: 'p1', x: pt.x, z: pt.z });
      this.usingPointerP1 = true;
      this.lastPointerMoveP1 = performance.now();
      return;
    }
    const existing = this.pointerTargets.get(e.pointerId);
    if (existing) {
      existing.x = pt.x;
      existing.z = pt.z;
      if (existing.team === 'p1') this.lastPointerMoveP1 = performance.now();
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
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
    const rawDt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;
    this.elapsed += rawDt;

    if (!this.contextLost) {
      this.update(rawDt);
      this.renderer.render(this.scene, this.camera);
    }

    if (now - this.lastSnapTime > 70) {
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

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner = null;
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

      this.updateParticles(dt);
      this.updateVisuals(dt);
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
      if (!this.isOvertime) {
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
        this.powerUpSpawnTimer = 6.5 + Math.random() * 4.5;
      }
    }

    if (this.phase === 'menu') {
      this.driveAI(this.p1, dt, 'pro', true);
      this.driveAI(this.p2, dt, 'pro', true);
    } else if (this.phase === 'playing') {
      this.driveHumanP1(dt);
      if (this.mode === '2p') this.driveHumanP2(dt);
      else this.driveAI(this.p2, dt, this.difficulty, false);
    }

    const subSteps = 4;
    const subDt = dt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      if (this.stepPhysics(subDt)) break;
    }

    this.updatePowerUps(dt);
    this.updateParticles(dt);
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
    if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt * 4);
    if (s.swingTimer > 0) s.swingTimer = Math.max(0, s.swingTimer - dt);
    if (s.megaTimer > 0) {
      s.megaTimer = Math.max(0, s.megaTimer - dt);
      s.radius = ARENA.PADDLE_MEGA_RADIUS;
    } else {
      s.radius = ARENA.PADDLE_RADIUS;
    }
  }

  private applyDashIfActive(s: StrikerState, dt: number): boolean {
    if (s.dashTimer <= 0) return false;
    s.dashTimer = Math.max(0, s.dashTimer - dt);
    const dashSpeed = 30.0;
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
    if (this.keys.has('KeyA') || (this.mode === '1p' && this.keys.has('ArrowLeft'))) kx -= 1;
    if (this.keys.has('KeyD') || (this.mode === '1p' && this.keys.has('ArrowRight'))) kx += 1;
    if (this.keys.has('KeyW') || (this.mode === '1p' && this.keys.has('ArrowUp'))) kz -= 1;
    if (this.keys.has('KeyS') || (this.mode === '1p' && this.keys.has('ArrowDown'))) kz += 1;

    if (kx !== 0 || kz !== 0) {
      this.usingPointerP1 = false;
      for (const [pid, target] of this.pointerTargets.entries()) {
        if (target.team === 'p1') this.pointerTargets.delete(pid);
      }
      const len = Math.hypot(kx, kz);
      s.pos.x += (kx / len) * 17.8 * dt;
      s.pos.z += (kz / len) * 17.8 * dt;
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
            }
          }
        }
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
        const desiredMin = isFireShot
          ? ARENA.FIRE_SHOT_SPEED
          : Math.max(ARENA.BASE_BALL_SPEED + 1.5, speedBefore * 1.04 + paddleSpeed * 0.25);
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

        if (s.fireReady) {
          b.fire = true;
          s.fireReady = false;
          this.hitStopTimer = 0.04;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.52);
          this.pushBanner('fire', 'شوت آتشین!', s.team);
        } else if (s.dashTimer > 0) {
          b.fire = true;
          this.hitStopTimer = 0.028;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.36);
        } else if (outSpeed < 24) {
          b.fire = false;
        }

        b.lastHitter = s.team;
        s.hitFlash = 1.0;
        s.swingTimer = 0.26; // Athlete punches/swings arms forward!
        this.rallyCount++;

        const kmh = Math.round(outSpeed * 4.4);
        if (kmh > this.matchFastestKmh) this.matchFastestKmh = kmh;
        if (this.phase === 'playing' && kmh > this.stats.fastestShotKmh) {
          this.stats.fastestShotKmh = kmh;
          persistSavedStats(this.stats);
        }

        const speedRatio = Math.min(1, outSpeed / ARENA.MAX_BALL_SPEED);
        if (this.phase === 'playing') {
          this.sound.playPaddleHit(speedRatio, isFireShot);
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

    // Remove extra multiball spheres so nothing keeps bouncing or triggers a stray event.
    for (let i = this.balls.length - 1; i >= 0; i--) {
      if (this.balls[i] !== scoringBall) {
        this.scene.remove(this.balls[i].visual.root);
        this.balls.splice(i, 1);
      }
    }

    if (scorer === 'p1') {
      this.p1Score++;
      this.p2GoalFlash = 1.0;
      this.stats.totalGoals++;
      this.stats.coins += 20;
      this.lastMatchCoins += 20;
      persistSavedStats(this.stats);
    } else {
      this.p2Score++;
      this.p1GoalFlash = 1.0;
    }

    this.lastScorer = scorer;
    this.shakeIntensity = 0.85;
    this.crowdExcitement = 1.0;
    this.sound.playGoal(scorer === 'p1');

    this.burstParticles(scoringBall.pos.x, 1.0, scoringBall.pos.z, scorer === 'p1' ? arena.p1Accent : arena.p2Accent, 55, 14, 7.5);
    this.burstParticles(scoringBall.pos.x, 1.0, scoringBall.pos.z, 0xffd166, 35, 11, 9.0);

    this.phase = 'goal';
    this.goalPauseTimer = 1.65;
    this.emitSnapshot(true);
  }

  private checkVictoryAfterGoal(): boolean {
    if (this.isOvertime || this.p1Score >= this.targetScore || this.p2Score >= this.targetScore) {
      this.finishMatch(this.p1Score > this.p2Score ? 'p1' : 'p2');
      return true;
    }
    return false;
  }

  private finishMatch(winner: 'p1' | 'p2' | 'draw'): void {
    this.phase = 'gameover';
    this.winner = winner;
    this.sound.playVictory(winner === 'p1');

    // Award match completion + victory bonus coins!
    const matchBonus = winner === 'p1' ? 75 : 30;
    this.stats.coins += matchBonus;
    this.lastMatchCoins += matchBonus;

    if (this.mode === '1p') {
      if (winner === 'p1') {
        this.stats.wins++;
        this.stats.streak++;
        if (this.stats.streak > this.stats.bestStreak) this.stats.bestStreak = this.stats.streak;
      } else if (winner === 'p2') {
        this.stats.losses++;
        this.stats.streak = 0;
      }
    }
    persistSavedStats(this.stats);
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

      // Lean body physically into movement
      s.visual.body.rotation.z = THREE.MathUtils.damp(s.visual.body.rotation.z, -s.vel.x * 0.015, 12, dt);
      s.visual.body.rotation.x = THREE.MathUtils.damp(s.visual.body.rotation.x, s.vel.z * 0.012, 12, dt);

      // Athlete hover bob & heroic arm swing on hit!
      s.visual.athlete.position.y = 0.18 + Math.sin(this.elapsed * 5.2 + (s.team === 'p1' ? 0 : 1.7)) * 0.05;
      const swingTarget = s.swingTimer > 0 ? (s.team === 'p1' ? -0.45 : 0.45) : 0;
      s.visual.arms.rotation.x = THREE.MathUtils.damp(s.visual.arms.rotation.x, swingTarget, 18, dt);

      s.visual.coreMat.emissiveIntensity = 1.85 + s.hitFlash * 2.5;
      s.visual.ringMat.emissiveIntensity = 1.45 + (s.dashTimer > 0 ? 3.2 : s.hitFlash * 1.8);
      s.visual.bumperMat.emissiveIntensity = 0.75 + s.hitFlash * 2.4;
      s.visual.thrusterMat.opacity = THREE.MathUtils.clamp(0.35 + Math.hypot(s.vel.x, s.vel.z) * 0.04, 0.35, 1);
      s.visual.fireHalo.visible = s.fireReady;
      if (s.fireReady) {
        s.visual.fireHalo.rotation.z += dt * 4.5;
        const pulse = 1 + Math.sin(this.elapsed * 12) * 0.07;
        s.visual.fireHalo.scale.set(pulse, pulse, 1);
      }
      s.visual.megaScaleRing.visible = s.megaTimer > 0;
      s.visual.iceCage.visible = s.frozenTimer > 0;
      if (s.frozenTimer > 0) s.visual.iceCage.rotation.y += dt * 0.8;
    };
    syncStriker(this.p1);
    syncStriker(this.p2);

    this.trailTimer += dt;
    const emitTrail = this.trailTimer > (this.isSoftwareGl ? 0.08 : 0.022);
    if (emitTrail) this.trailTimer = 0;

    const ballSkin = SHOP_BALLS.find((bs) => bs.id === this.stats.equippedBall) ?? SHOP_BALLS[0];
    for (const b of this.balls) {
      b.visual.root.position.set(b.pos.x, 0, b.pos.z);
      const spd = Math.hypot(b.vel.x, b.vel.z);
      b.visual.core.rotation.x += b.vel.z * dt * 1.1;
      b.visual.core.rotation.z -= b.vel.x * dt * 1.1;
      if (b.visual.coreMat.map) b.visual.coreMat.map.offset.x += dt * (b.fire ? 0.95 : 0.38);

      const iceActive = this.p1.frozenTimer > 0 || this.p2.frozenTimer > 0;
      b.visual.coreMat.emissive.setHex(b.fire ? ballSkin.fireHex : iceActive ? 0x67e8f9 : ballSkin.emissiveHex);
      b.visual.coreMat.emissiveIntensity = b.fire ? 2.6 : 1.7;
      b.visual.light.color.setHex(b.fire ? ballSkin.fireHex : ballSkin.emissiveHex);
      b.visual.light.intensity = b.fire ? 10.5 : 6.2;

      b.visual.ringA.rotation.y += dt * (b.fire ? 11 : 4.5);
      b.visual.ringA.rotation.x += dt * 2.2;
      b.visual.ringB.rotation.z -= dt * (b.fire ? 9 : 3.6);

      if (emitTrail && spd > 4.5) {
        this.burstParticles(
          b.pos.x,
          ARENA.BALL_RADIUS + 0.04,
          b.pos.z,
          b.fire ? ballSkin.fireHex : ballSkin.emissiveHex,
          b.fire ? 2 : 1,
          b.fire ? 2.8 : 1.1,
          0.9,
        );
      }
    }

    this.p1GoalFlash = Math.max(0, this.p1GoalFlash - dt * 1.6);
    this.p2GoalFlash = Math.max(0, this.p2GoalFlash - dt * 1.6);
    this.stadium.p1GoalBars.opacity = 0.4 + this.p1GoalFlash * 0.6;
    this.stadium.p2GoalBars.opacity = 0.4 + this.p2GoalFlash * 0.6;
    for (let i = 0; i < 4; i++) {
      this.cornerFlash[i] = Math.max(0, this.cornerFlash[i] - dt * 3.5);
      this.stadium.cornerBumperMats[i].emissiveIntensity = 1.2 + this.cornerFlash[i] * 3.8;
    }

    // Animated two-part human spectators bouncing together!
    const count = this.stadium.crowdBodies.count;
    for (let i = 0; i < count; i++) {
      this.stadium.crowdBodies.getMatrixAt(i, _mat4);
      this.stadium.crowdHeads.getMatrixAt(i, _headMat4);
      const bounce =
        Math.abs(Math.sin(this.elapsed * (2.6 + this.crowdExcitement * 5.2) + this.stadium.crowdPhase[i])) *
        (0.08 + this.crowdExcitement * 0.44);
      const baseY = this.stadium.crowdBaseY[i];
      _mat4.elements[13] = baseY + bounce;
      _headMat4.elements[13] = baseY + 0.44 + bounce;
      this.stadium.crowdBodies.setMatrixAt(i, _mat4);
      this.stadium.crowdHeads.setMatrixAt(i, _headMat4);
    }
    this.stadium.crowdBodies.instanceMatrix.needsUpdate = true;
    this.stadium.crowdHeads.instanceMatrix.needsUpdate = true;
    this.stadium.dustMotes.rotation.y += dt * 0.03;
  }

  private updateCamera(dt: number): void {
    const primaryBall = this.balls[0];
    const bx = primaryBall ? primaryBall.pos.x : 0;
    const bz = primaryBall ? primaryBall.pos.z : 0;
    const ballSpd = primaryBall ? Math.hypot(primaryBall.vel.x, primaryBall.vel.z) : 0;

    if (this.phase === 'menu') {
      const angle = Math.sin(this.elapsed * 0.24) * 0.58;
      _targetCamPos.set(Math.sin(angle) * 20, 12.2 + Math.sin(this.elapsed * 0.4) * 1.4, Math.cos(angle) * 20);
      _targetLook.set(bx * 0.25, 0.35, bz * 0.25);
    } else if (this.cameraPreset === 'overhead') {
      _targetCamPos.set(0, 29.5, 5.2);
      _targetLook.set(0, 0, 0.2);
    } else if (this.cameraPreset === 'behind') {
      _targetCamPos.set(this.p1.pos.x * 0.52, 8.2, ARENA.HALF_L + 9.2);
      _targetLook.set(bx * 0.45, 0.3, bz * 0.35 - 2.0);
    } else {
      _targetCamPos.set(bx * 0.32, 16.4, 21.8 + bz * 0.14);
      _targetLook.set(bx * 0.26, 0.25, bz * 0.25);
    }

    const dampK = this.isSoftwareGl ? 10 : 5.2;
    this.camCurrentPos.x = THREE.MathUtils.damp(this.camCurrentPos.x, _targetCamPos.x, dampK, dt);
    this.camCurrentPos.y = THREE.MathUtils.damp(this.camCurrentPos.y, _targetCamPos.y, dampK, dt);
    this.camCurrentPos.z = THREE.MathUtils.damp(this.camCurrentPos.z, _targetCamPos.z, dampK, dt);
    this.camCurrentLook.x = THREE.MathUtils.damp(this.camCurrentLook.x, _targetLook.x, dampK * 1.2, dt);
    this.camCurrentLook.y = THREE.MathUtils.damp(this.camCurrentLook.y, _targetLook.y, dampK * 1.2, dt);
    this.camCurrentLook.z = THREE.MathUtils.damp(this.camCurrentLook.z, _targetLook.z, dampK * 1.2, dt);

    const targetFov = this.phase === 'menu' ? 45 : 46 + Math.max(0, (ballSpd - 20) * 0.28);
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
      p1DashReady: Math.max(0, Math.min(1, 1 - this.p1.dashCooldown / ARENA.DASH_COOLDOWN)),
      p2DashReady: Math.max(0, Math.min(1, 1 - this.p2.dashCooldown / ARENA.DASH_COOLDOWN)),
      p1Frozen: this.p1.frozenTimer > 0,
      p2Frozen: this.p2.frozenTimer > 0,
      p1FireReady: this.p1.fireReady,
      p2FireReady: this.p2.fireReady,
      p1MegaTimer: this.p1.megaTimer,
      p2MegaTimer: this.p2.megaTimer,
      banner: this.banner,
      audioMode: this.sound.getAudioMode(),
      sfxEnabled: this.sound.isSfxOn(),
      matchFastestKmh: this.matchFastestKmh,
      lastMatchCoins: this.lastMatchCoins,
      stats: { ...this.stats },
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
