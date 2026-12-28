import type { AudioMode } from './soundEngine';

export type GameMode = '1p' | '2p';
export type Difficulty = 'easy' | 'pro' | 'legend';
export type CameraPreset = 'broadcast' | 'behind' | 'overhead';
export type GamePhase = 'menu' | 'countdown' | 'playing' | 'goal' | 'paused' | 'gameover';
export type PowerUpType = 'fire' | 'ice' | 'mega' | 'multiball';

export type ArenaId = 'desert' | 'arctic' | 'tokyo' | 'magma';
export type StrikerSkinId = 'striker' | 'samurai' | 'valkyrie' | 'titan';
export type BallSkinId = 'solar' | 'frost' | 'void' | 'obsidian';

export interface ActivePowerUpBanner {
  type: PowerUpType;
  label: string;
  owner: 'p1' | 'p2';
  id: number;
}

export interface ShopArenaItem {
  id: ArenaId;
  name: string;
  subtitle: string;
  price: number;
  swatch: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogHex: number;
  bgHex: number;
  groundHex: number;
  spireHex: number;
  pitchTop: string;
  pitchBot: string;
  dustHex: number;
  p1Accent: number;
  p2Accent: number;
}

export interface ShopSkinItem {
  id: StrikerSkinId;
  name: string;
  subtitle: string;
  price: number;
  swatch: string;
  primaryHex: number;
  armorHex: number;
  trimHex: number;
}

export interface ShopBallItem {
  id: BallSkinId;
  name: string;
  subtitle: string;
  price: number;
  swatch: string;
  coreStops: [string, string, string, string];
  emissiveHex: number;
  fireHex: number;
  ringHex: number;
}

export const SHOP_ARENAS: ShopArenaItem[] = [
  {
    id: 'desert',
    name: 'غروب صحرا',
    subtitle: 'استادیوم شیشه‌ای زیر آفتاب سرخ',
    price: 0,
    swatch: 'linear-gradient(135deg, #d97236 0%, #3b1d2e 55%, #0f2736 100%)',
    skyTop: '#070917',
    skyMid: '#311a39',
    skyHorizon: '#e07a39',
    fogHex: 0x2a1826,
    bgHex: 0x1e1424,
    groundHex: 0x623f2b,
    spireHex: 0x5c372a,
    pitchTop: '#241812',
    pitchBot: '#09222d',
    dustHex: 0xffc978,
    p1Accent: 0x22d3ee,
    p2Accent: 0xf59e0b,
  },
  {
    id: 'arctic',
    name: 'یخبندان شفق',
    subtitle: 'میدان یخی زیر نورهای سبز قطبی',
    price: 250,
    swatch: 'linear-gradient(135deg, #10b981 0%, #0ea5e9 55%, #0f172a 100%)',
    skyTop: '#030816',
    skyMid: '#072a3a',
    skyHorizon: '#2dd4bf',
    fogHex: 0x0b2236,
    bgHex: 0x071828,
    groundHex: 0xcbe8f6,
    spireHex: 0x7dd3fc,
    pitchTop: '#0e283b',
    pitchBot: '#0b1e36',
    dustHex: 0xa5f3fc,
    p1Accent: 0x38bdf8,
    p2Accent: 0x34d399,
  },
  {
    id: 'tokyo',
    name: 'شب‌های توکیو',
    subtitle: 'پشت‌بام آسمان‌خراش‌های نئونی در شب',
    price: 450,
    swatch: 'linear-gradient(135deg, #ec4899 0%, #3b0764 55%, #06b6d4 100%)',
    skyTop: '#04020d',
    skyMid: '#1e0b3a',
    skyHorizon: '#db2777',
    fogHex: 0x160a2a,
    bgHex: 0x0d061c,
    groundHex: 0x141322,
    spireHex: 0x1e2038,
    pitchTop: '#240f2a',
    pitchBot: '#0a1c2e',
    dustHex: 0xf472b6,
    p1Accent: 0x06b6d4,
    p2Accent: 0xf43f5e,
  },
  {
    id: 'magma',
    name: 'دهانه آتشفشان',
    subtitle: 'دژ بازالتی بر فراز گدازه‌های مذاب',
    price: 750,
    swatch: 'linear-gradient(135deg, #ef4444 0%, #7c2d12 55%, #1c1917 100%)',
    skyTop: '#120504',
    skyMid: '#3d100a',
    skyHorizon: '#f97316',
    fogHex: 0x2b0d09,
    bgHex: 0x1b0806,
    groundHex: 0x291814,
    spireHex: 0x1c1412,
    pitchTop: '#2b120e',
    pitchBot: '#1c1012',
    dustHex: 0xfb923c,
    p1Accent: 0x38bdf8,
    p2Accent: 0xf97316,
  },
];

export const SHOP_SKINS: ShopSkinItem[] = [
  {
    id: 'striker',
    name: 'مبارز آرنا',
    subtitle: 'زره کلاسیک سریع و خوش‌دست',
    price: 0,
    swatch: 'linear-gradient(135deg, #22d3ee 0%, #0f172a 100%)',
    primaryHex: 0x22d3ee,
    armorHex: 0x102a3c,
    trimHex: 0x94a3b8,
  },
  {
    id: 'samurai',
    name: 'رونین سرخ',
    subtitle: 'کلاه مخروطی سامورایی و شال‌آویز',
    price: 220,
    swatch: 'linear-gradient(135deg, #ef4444 0%, #1c1917 65%, #f59e0b 100%)',
    primaryHex: 0xf43f5e,
    armorHex: 0x1c1917,
    trimHex: 0xfbbf24,
  },
  {
    id: 'valkyrie',
    name: 'والکیری نوری',
    subtitle: 'بال‌های انرژی و زره نقره‌ای',
    price: 420,
    swatch: 'linear-gradient(135deg, #a855f7 0%, #e2e8f0 65%, #38bdf8 100%)',
    primaryHex: 0xc084fc,
    armorHex: 0xdbeafe,
    trimHex: 0x38bdf8,
  },
  {
    id: 'titan',
    name: 'تایتان طلایی',
    subtitle: 'زره سنگین قهرمانان با هاله طلایی',
    price: 700,
    swatch: 'linear-gradient(135deg, #facc15 0%, #78350f 65%, #18181b 100%)',
    primaryHex: 0xfacc15,
    armorHex: 0x272017,
    trimHex: 0xf59e0b,
  },
];

export const SHOP_BALLS: ShopBallItem[] = [
  {
    id: 'solar',
    name: 'خورشیدی کلاسیک',
    subtitle: 'گدازه درخشان استاندارد',
    price: 0,
    swatch: 'radial-gradient(circle, #fff7cc 0%, #ff9900 50%, #cc2900 100%)',
    coreStops: ['#fff7cc', '#ffae19', '#ff4500', '#fff2b0'],
    emissiveHex: 0xff8c1a,
    fireHex: 0xff3b00,
    ringHex: 0xfff3c4,
  },
  {
    id: 'frost',
    name: 'کریستال یخی',
    subtitle: 'هسته یخ‌زده با هاله آبی شفاف',
    price: 180,
    swatch: 'radial-gradient(circle, #f0f9ff 0%, #38bdf8 55%, #0369a1 100%)',
    coreStops: ['#f0f9ff', '#7dd3fc', '#0284c7', '#e0f2fe'],
    emissiveHex: 0x38bdf8,
    fireHex: 0x0ea5e9,
    ringHex: 0xe0f2fe,
  },
  {
    id: 'void',
    name: 'پلاسما کیهانی',
    subtitle: 'انرژی بنفش با درخشش الکتریکی',
    price: 340,
    swatch: 'radial-gradient(circle, #faf5ff 0%, #c084fc 50%, #6b21a8 100%)',
    coreStops: ['#faf5ff', '#d8b4fe', '#9333ea', '#f3e8ff'],
    emissiveHex: 0xa855f7,
    fireHex: 0xec4899,
    ringHex: 0xf5d0fe,
  },
  {
    id: 'obsidian',
    name: 'طلای سیاه',
    subtitle: 'سیاه‌چاله آتشین ویژه قهرمانان',
    price: 580,
    swatch: 'radial-gradient(circle, #fef08a 0%, #ca8a04 42%, #09090b 100%)',
    coreStops: ['#fef9c3', '#eab308', '#18181b', '#facc15'],
    emissiveHex: 0xfacc15,
    fireHex: 0xff5500,
    ringHex: 0xfef08a,
  },
];

export interface SavedStats {
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  fastestShotKmh: number;
  totalGoals: number;
  coins: number;
  unlockedArenas: ArenaId[];
  unlockedSkins: StrikerSkinId[];
  unlockedBalls: BallSkinId[];
  equippedArena: ArenaId;
  equippedSkin: StrikerSkinId;
  equippedBall: BallSkinId;
}

export interface GameSnapshot {
  phase: GamePhase;
  mode: GameMode;
  difficulty: Difficulty;
  cameraPreset: CameraPreset;
  targetScore: number;
  p1Score: number;
  p2Score: number;
  timeRemaining: number;
  isOvertime: boolean;
  countdownValue: number;
  lastScorer: 'p1' | 'p2' | null;
  winner: 'p1' | 'p2' | 'draw' | null;
  ballSpeedKmh: number;
  rallyCount: number;
  p1DashReady: number;
  p2DashReady: number;
  p1Frozen: boolean;
  p2Frozen: boolean;
  p1FireReady: boolean;
  p2FireReady: boolean;
  p1MegaTimer: number;
  p2MegaTimer: number;
  banner: ActivePowerUpBanner | null;
  audioMode: AudioMode;
  sfxEnabled: boolean;
  matchFastestKmh: number;
  lastMatchCoins: number;
  stats: SavedStats;
}

export const ARENA = {
  WIDTH: 14,
  HALF_W: 7,
  LENGTH: 24,
  HALF_L: 12,
  GOAL_WIDTH: 5.0,
  GOAL_HALF_W: 2.5,
  GOAL_DEPTH: 1.8,
  WALL_HEIGHT: 1.15,
  BALL_RADIUS: 0.52,
  PADDLE_RADIUS: 0.94,
  PADDLE_MEGA_RADIUS: 1.34,
  CENTER_GAP: 0.15,
  CORNER_BEVEL: 1.35,
  BASE_BALL_SPEED: 16.5,
  MAX_BALL_SPEED: 38.0,
  FIRE_SHOT_SPEED: 36.5,
  DASH_COOLDOWN: 3.0,
  DASH_DURATION: 0.18,
  MEGA_DURATION: 7.0,
  ICE_DURATION: 3.2,
  MATCH_SECONDS: 90,
} as const;

export const POWERUP_META: Record<
  PowerUpType,
  { label: string; short: string; colorHex: number; cssColor: string }
> = {
  fire: {
    label: 'شوت آتشین',
    short: 'آتشین',
    colorHex: 0xff5a1f,
    cssColor: '#ff5a1f',
  },
  ice: {
    label: 'یخ‌زدگی حریف',
    short: 'یخی',
    colorHex: 0x38bdf8,
    cssColor: '#38bdf8',
  },
  mega: {
    label: 'سپر غول‌پیکر',
    short: 'سپر بزرگ',
    colorHex: 0xa855f7,
    cssColor: '#a855f7',
  },
  multiball: {
    label: 'دو توپ همزمان',
    short: 'دوتایی',
    colorHex: 0xfacc15,
    cssColor: '#facc15',
  },
};

export const CREATOR_INFO = {
  name: 'دانیال عبدالهی',
  email: 'daniyl1391kerman@gmail.com',
} as const;

const STATS_KEY = 'solar_striker_save_v2';

export function getDefaultStats(): SavedStats {
  return {
    wins: 0,
    losses: 0,
    streak: 0,
    bestStreak: 0,
    fastestShotKmh: 0,
    totalGoals: 0,
    coins: 200, // friendly starter gift so players can immediately explore the shop!
    unlockedArenas: ['desert'],
    unlockedSkins: ['striker'],
    unlockedBalls: ['solar'],
    equippedArena: 'desert',
    equippedSkin: 'striker',
    equippedBall: 'solar',
  };
}

export function loadSavedStats(): SavedStats {
  const def = getDefaultStats();
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return def;
    const p = JSON.parse(raw) as Partial<SavedStats>;
    return {
      wins: Number(p.wins) || 0,
      losses: Number(p.losses) || 0,
      streak: Number(p.streak) || 0,
      bestStreak: Number(p.bestStreak) || 0,
      fastestShotKmh: Number(p.fastestShotKmh) || 0,
      totalGoals: Number(p.totalGoals) || 0,
      coins: typeof p.coins === 'number' && Number.isFinite(p.coins) ? Math.max(0, Math.floor(p.coins)) : def.coins,
      unlockedArenas: Array.isArray(p.unlockedArenas) && p.unlockedArenas.length ? p.unlockedArenas : ['desert'],
      unlockedSkins: Array.isArray(p.unlockedSkins) && p.unlockedSkins.length ? p.unlockedSkins : ['striker'],
      unlockedBalls: Array.isArray(p.unlockedBalls) && p.unlockedBalls.length ? p.unlockedBalls : ['solar'],
      equippedArena: p.equippedArena || 'desert',
      equippedSkin: p.equippedSkin || 'striker',
      equippedBall: p.equippedBall || 'solar',
    };
  } catch {
    return def;
  }
}

export function persistSavedStats(stats: SavedStats): void {
  try {
    window.localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors.
  }
}
