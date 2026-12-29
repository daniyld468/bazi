import type { AudioMode } from './soundEngine';

export type GameMode = '1p' | '2p' | 'survival' | 'cup' | 'online';
export type Difficulty = 'easy' | 'pro' | 'legend';
export type CameraPreset = 'broadcast' | 'behind' | 'overhead';
export type GamePhase = 'menu' | 'countdown' | 'playing' | 'goal' | 'paused' | 'gameover';
export type PowerUpType =
  | 'fire'
  | 'ice'
  | 'mega'
  | 'multiball'
  | 'lightning'
  | 'wall'
  | 'slowmo'
  | 'curve';
export type UpgradeId = 'power' | 'speed' | 'charge';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export const RARITY_META: Record<
  Rarity,
  { label: string; color: string; border: string; bg: string; glow: string }
> = {
  common: {
    label: 'معمولی',
    color: '#94a3b8',
    border: 'rgba(148,163,184,0.35)',
    bg: 'rgba(148,163,184,0.12)',
    glow: '0 0 12px rgba(148,163,184,0.18)',
  },
  rare: {
    label: 'نادر',
    color: '#38bdf8',
    border: 'rgba(56,189,248,0.55)',
    bg: 'rgba(56,189,248,0.14)',
    glow: '0 0 18px rgba(56,189,248,0.28)',
  },
  epic: {
    label: 'حماسی',
    color: '#c084fc',
    border: 'rgba(192,132,252,0.65)',
    bg: 'rgba(192,132,252,0.16)',
    glow: '0 0 22px rgba(192,132,252,0.34)',
  },
  legendary: {
    label: 'افسانه‌ای',
    color: '#facc15',
    border: 'rgba(250,204,21,0.75)',
    bg: 'rgba(250,204,21,0.18)',
    glow: '0 0 26px rgba(250,204,21,0.42)',
  },
};

export type ArenaId = 'desert' | 'arctic' | 'tokyo' | 'magma';
export type StrikerSkinId = 'striker' | 'samurai' | 'valkyrie' | 'titan';
export type BallSkinId = 'solar' | 'frost' | 'void' | 'obsidian';
export type TrailId = 'solar' | 'neon' | 'frost' | 'dragon';
export type GoalFxId = 'volcano' | 'thunder' | 'aurora' | 'goldnova';

export type ShopFocus = 'none' | 'arena' | 'skin' | 'ball' | 'fx';

export type MissionId =
  | 'goals_5'
  | 'fire_3'
  | 'speed_125'
  | 'super_2'
  | 'rally_8'
  | 'win_cup'
  | 'play_online';

export interface MissionDef {
  id: MissionId;
  title: string;
  target: number;
  reward: number;
  xp: number;
}

export const MISSIONS: MissionDef[] = [
  { id: 'goals_5', title: '۵ گل به حریف بزن', target: 5, reward: 100, xp: 60 },
  { id: 'fire_3', title: '۳ بار شوت آتشین بزن', target: 3, reward: 90, xp: 50 },
  { id: 'speed_125', title: 'شوت بالای ۱۲۵ کیلومتر بر ساعت', target: 125, reward: 120, xp: 75 },
  { id: 'super_2', title: '۲ بار سوپر شوت اتمی بزن', target: 2, reward: 140, xp: 90 },
  { id: 'rally_8', title: 'رالی ۸ ضربه‌ای متوالی', target: 8, reward: 130, xp: 85 },
  { id: 'play_online', title: '۱ مسابقه دونفره آنلاین یا هات‌اسپات', target: 1, reward: 200, xp: 140 },
  { id: 'win_cup', title: 'قهرمانی در جام حذفی', target: 1, reward: 260, xp: 180 },
];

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
  rarity: Rarity;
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
  keyLightHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  rimLightHex: number;
  backLightHex: number;
}

export interface ShopSkinItem {
  id: StrikerSkinId;
  name: string;
  subtitle: string;
  price: number;
  rarity: Rarity;
  tag: string;
  stats: { power: number; agility: number; aura: number };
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
  rarity: Rarity;
  swatch: string;
  coreStops: [string, string, string, string];
  emissiveHex: number;
  fireHex: number;
  ringHex: number;
}

export interface ShopTrailItem {
  id: TrailId;
  name: string;
  subtitle: string;
  price: number;
  rarity: Rarity;
  swatch: string;
  normalHex: number;
  fireHex: number;
}

export interface ShopGoalFxItem {
  id: GoalFxId;
  name: string;
  subtitle: string;
  price: number;
  rarity: Rarity;
  swatch: string;
  colors: [number, number, number];
}

export const APP_VERSION_CODE = 1;
export const APP_VERSION_NAME = '1.0.0';
export const IS_ADMIN_BUILD = import.meta.env.VITE_ADMIN_BUILD === 'true';

export const SHOP_ARENAS: ShopArenaItem[] = [
  {
    id: 'desert',
    name: 'کویر یزد',
    subtitle: 'میدان فیروزه‌ای میان بادگیرها و غروب طلایی کویر',
    price: 0,
    rarity: 'common',
    swatch: 'linear-gradient(135deg, #e89b3c 0%, #7c3f1d 52%, #0e7490 100%)',
    skyTop: '#0b1426',
    skyMid: '#522833',
    skyHorizon: '#e59143',
    fogHex: 0x3b2223,
    bgHex: 0x26171d,
    groundHex: 0x9b6b43,
    spireHex: 0x805130,
    pitchTop: '#114b5f',
    pitchBot: '#093446',
    dustHex: 0xffd580,
    p1Accent: 0x14b8a6,
    p2Accent: 0xf59e0b,
    keyLightHex: 0xffe6ba,
    hemiSkyHex: 0x93d5f0,
    hemiGroundHex: 0x7c4a2b,
    rimLightHex: 0x2dd4bf,
    backLightHex: 0xf59e0b,
  },
  {
    id: 'arctic',
    name: 'فیروزه اصفهان',
    subtitle: 'شبستان لاجوردی با کاشی‌کاری فیروزه‌ای و مرمر',
    price: 250,
    rarity: 'rare',
    swatch: 'linear-gradient(135deg, #14b8a6 0%, #0369a1 55%, #172554 100%)',
    skyTop: '#050c24',
    skyMid: '#0c2c52',
    skyHorizon: '#14b8a6',
    fogHex: 0x0b2540,
    bgHex: 0x071a30,
    groundHex: 0x164e63,
    spireHex: 0x2dd4bf,
    pitchTop: '#0c3b54',
    pitchBot: '#092347',
    dustHex: 0x99f6e4,
    p1Accent: 0x2dd4bf,
    p2Accent: 0xfbbf24,
    keyLightHex: 0xe6fbff,
    hemiSkyHex: 0x5eead4,
    hemiGroundHex: 0x1e3a5f,
    rimLightHex: 0x0ea5e9,
    backLightHex: 0x14b8a6,
  },
  {
    id: 'tokyo',
    name: 'شب تهران (آزادی)',
    subtitle: 'پایتخت درخشنده زیر آسمان فیروزه‌ای و طلایی شب',
    price: 450,
    rarity: 'epic',
    swatch: 'linear-gradient(135deg, #06b6d4 0%, #1e1b4b 55%, #f59e0b 100%)',
    skyTop: '#05081a',
    skyMid: '#152048',
    skyHorizon: '#0891b2',
    fogHex: 0x0f1a36,
    bgHex: 0x091126,
    groundHex: 0x1a2033,
    spireHex: 0x334155,
    pitchTop: '#0e243a',
    pitchBot: '#1b1e36',
    dustHex: 0xfcd34d,
    p1Accent: 0x22d3ee,
    p2Accent: 0xf59e0b,
    keyLightHex: 0xfef3c7,
    hemiSkyHex: 0x67e8f9,
    hemiGroundHex: 0x1e293b,
    rimLightHex: 0x06b6d4,
    backLightHex: 0xf59e0b,
  },
  {
    id: 'magma',
    name: 'آتشکده پارسه',
    subtitle: 'ستون‌های سنگی تخت جمشید با شعله‌های آتشدان',
    price: 750,
    rarity: 'legendary',
    swatch: 'linear-gradient(135deg, #ea580c 0%, #7c2d12 52%, #1c1917 100%)',
    skyTop: '#140805',
    skyMid: '#451a0d',
    skyHorizon: '#f59e0b',
    fogHex: 0x2c120b,
    bgHex: 0x1c0b07,
    groundHex: 0x3d281f,
    spireHex: 0x2b1d17,
    pitchTop: '#331610',
    pitchBot: '#1f1210',
    dustHex: 0xfbbf24,
    p1Accent: 0x2dd4bf,
    p2Accent: 0xf97316,
    keyLightHex: 0xffd7a1,
    hemiSkyHex: 0xfb923c,
    hemiGroundHex: 0x451a03,
    rimLightHex: 0xf59e0b,
    backLightHex: 0xef4444,
  },
];

export const SHOP_SKINS: ShopSkinItem[] = [
  {
    id: 'striker',
    name: 'پهلوان میدان',
    subtitle: 'زره فیروزه‌ای و فولاد آب‌دیده ایرانی',
    price: 0,
    rarity: 'common',
    tag: 'متعادل',
    stats: { power: 72, agility: 78, aura: 64 },
    swatch: 'linear-gradient(135deg, #14b8a6 0%, #0f172a 100%)',
    primaryHex: 0x14b8a6,
    armorHex: 0x132b38,
    trimHex: 0xd9b36c,
  },
  {
    id: 'samurai',
    name: 'سپهبد سرخ',
    subtitle: 'کلاه‌خود کهن با ردا و نشان زرین دربار',
    price: 220,
    rarity: 'rare',
    tag: 'سرعتی',
    stats: { power: 82, agility: 92, aura: 80 },
    swatch: 'linear-gradient(135deg, #dc2626 0%, #1c1917 65%, #f59e0b 100%)',
    primaryHex: 0xe11d48,
    armorHex: 0x261515,
    trimHex: 0xfbbf24,
  },
  {
    id: 'valkyrie',
    name: 'سیمرغ فیروزه',
    subtitle: 'بال‌های افسانه‌ای فیروزه‌ای و زره نقره‌ای',
    price: 420,
    rarity: 'epic',
    tag: 'آسمانی',
    stats: { power: 88, agility: 94, aura: 92 },
    swatch: 'linear-gradient(135deg, #06b6d4 0%, #e2e8f0 65%, #1d4ed8 100%)',
    primaryHex: 0x2dd4bf,
    armorHex: 0xe2e8f0,
    trimHex: 0x0284c7,
  },
  {
    id: 'titan',
    name: 'رستم زرین',
    subtitle: 'زره زرین پهلوان بزرگ با تاج آفتاب',
    price: 700,
    rarity: 'legendary',
    tag: 'اسطوره‌ای',
    stats: { power: 99, agility: 86, aura: 100 },
    swatch: 'linear-gradient(135deg, #facc15 0%, #92400e 65%, #18181b 100%)',
    primaryHex: 0xfacc15,
    armorHex: 0x291e12,
    trimHex: 0xf59e0b,
  },
];

export const SHOP_BALLS: ShopBallItem[] = [
  {
    id: 'solar',
    name: 'خورشید آناهیتا',
    subtitle: 'گوی آتشین زرین با هاله خورشید',
    price: 0,
    rarity: 'common',
    swatch: 'radial-gradient(circle, #fff7cc 0%, #f59e0b 50%, #b45309 100%)',
    coreStops: ['#fff7cc', '#fbbf24', '#ea580c', '#fef3c7'],
    emissiveHex: 0xf59e0b,
    fireHex: 0xea580c,
    ringHex: 0xfef3c7,
  },
  {
    id: 'frost',
    name: 'فیروزه نیشابور',
    subtitle: 'گوی تراش‌خورده فیروزه ناب خراسان',
    price: 180,
    rarity: 'rare',
    swatch: 'radial-gradient(circle, #ccfbf1 0%, #14b8a6 55%, #0f766e 100%)',
    coreStops: ['#f0fdfa', '#5eead4', '#0d9488', '#ccfbf1'],
    emissiveHex: 0x14b8a6,
    fireHex: 0x06b6d4,
    ringHex: 0xccfbf1,
  },
  {
    id: 'void',
    name: 'لاجورد کاشان',
    subtitle: 'سنگ آسمانی لاجورد با درخشش زر',
    price: 340,
    rarity: 'epic',
    swatch: 'radial-gradient(circle, #e0f2fe 0%, #1d4ed8 52%, #172554 100%)',
    coreStops: ['#eff6ff', '#60a5fa', '#1e3a8a', '#fde68a'],
    emissiveHex: 0x3b82f6,
    fireHex: 0xf59e0b,
    ringHex: 0xfde68a,
  },
  {
    id: 'obsidian',
    name: 'عقیق و زر',
    subtitle: 'گوی سلطنتی عقیق سرخ با رگه‌های طلا',
    price: 580,
    rarity: 'legendary',
    swatch: 'radial-gradient(circle, #fef08a 0%, #b91c1c 48%, #1c1917 100%)',
    coreStops: ['#fef9c3', '#eab308', '#7f1d1d', '#facc15'],
    emissiveHex: 0xfacc15,
    fireHex: 0xef4444,
    ringHex: 0xfef08a,
  },
];

export const SHOP_TRAILS: ShopTrailItem[] = [
  {
    id: 'solar',
    name: 'شعله آفتاب',
    subtitle: 'نوار طلایی آتشین',
    price: 0,
    rarity: 'common',
    swatch: 'linear-gradient(90deg, #ea580c 0%, #facc15 65%, transparent 100%)',
    normalHex: 0xfbbf24,
    fireHex: 0xea580c,
  },
  {
    id: 'frost',
    name: 'موج فیروزه',
    subtitle: 'رد درخشان کاشی فیروزه‌ای',
    price: 160,
    rarity: 'rare',
    swatch: 'linear-gradient(90deg, #0d9488 0%, #5eead4 65%, transparent 100%)',
    normalHex: 0x14b8a6,
    fireHex: 0x2dd4bf,
  },
  {
    id: 'neon',
    name: 'پرتو لاجورد',
    subtitle: 'رد آبی لاجوردی و طلایی',
    price: 320,
    rarity: 'epic',
    swatch: 'linear-gradient(90deg, #f59e0b 0%, #2563eb 60%, transparent 100%)',
    normalHex: 0x3b82f6,
    fireHex: 0xf59e0b,
  },
  {
    id: 'dragon',
    name: 'نفس سیمرغ',
    subtitle: 'رد زمرد و زر افسانه‌ای',
    price: 520,
    rarity: 'legendary',
    swatch: 'linear-gradient(90deg, #facc15 0%, #10b981 55%, transparent 100%)',
    normalHex: 0x10b981,
    fireHex: 0xfacc15,
  },
];

export const SHOP_GOAL_FX: ShopGoalFxItem[] = [
  {
    id: 'volcano',
    name: 'آتشکده',
    subtitle: 'جرقه‌های زرین و نارنجی هنگام گل',
    price: 0,
    rarity: 'common',
    swatch: 'radial-gradient(circle, #fef08a 0%, #ea580c 55%, #7c2d12 100%)',
    colors: [0xea580c, 0xfacc15, 0xef4444],
  },
  {
    id: 'thunder',
    name: 'صاعقه البرز',
    subtitle: 'موج آبی و نقره‌ای قله‌ها',
    price: 200,
    rarity: 'rare',
    swatch: 'radial-gradient(circle, #e0f2fe 0%, #0ea5e9 55%, #1e3a8a 100%)',
    colors: [0x38bdf8, 0xe0f2fe, 0x1d4ed8],
  },
  {
    id: 'aurora',
    name: 'نور فیروزه‌ای',
    subtitle: 'درخشش فیروزه و طلا در میدان',
    price: 380,
    rarity: 'epic',
    swatch: 'radial-gradient(circle, #5eead4 0%, #0d9488 55%, #0f172a 100%)',
    colors: [0x2dd4bf, 0xfbbf24, 0x06b6d4],
  },
  {
    id: 'goldnova',
    name: 'زرپاش قهرمان',
    subtitle: 'باران طلا ویژه بزرگان آتش‌میدان',
    price: 620,
    rarity: 'legendary',
    swatch: 'radial-gradient(circle, #fef9c3 0%, #eab308 52%, #713f12 100%)',
    colors: [0xfacc15, 0xffffff, 0xf59e0b],
  },
];

export interface ShopUpgradeItem {
  id: UpgradeId;
  name: string;
  subtitle: string;
  maxLevel: number;
  basePrice: number;
  stepPrice: number;
  accent: string;
}

export const SHOP_UPGRADES: ShopUpgradeItem[] = [
  {
    id: 'power',
    name: 'قدرت شوت',
    subtitle: 'ضربه‌های تندتر و مهارنشدنی‌تر',
    maxLevel: 5,
    basePrice: 80,
    stepPrice: 70,
    accent: '#f97316',
  },
  {
    id: 'speed',
    name: 'چابکی و سرعت',
    subtitle: 'حرکت سریع‌تر بازیکن و جهش قوی‌تر',
    maxLevel: 5,
    basePrice: 80,
    stepPrice: 70,
    accent: '#22d3ee',
  },
  {
    id: 'charge',
    name: 'شارژ سوپر شوت',
    subtitle: 'پر شدن سریع‌تر نوار سوپر برای شوت اتمی',
    maxLevel: 5,
    basePrice: 90,
    stepPrice: 75,
    accent: '#facc15',
  },
];

export const DAILY_REWARDS = [
  { day: 1, coins: 60, xp: 30, label: 'روز ۱' },
  { day: 2, coins: 90, xp: 45, label: 'روز ۲' },
  { day: 3, coins: 120, xp: 60, label: 'روز ۳' },
  { day: 4, coins: 160, xp: 80, label: 'روز ۴' },
  { day: 5, coins: 220, xp: 110, label: 'روز ۵' },
  { day: 6, coins: 300, xp: 150, label: 'روز ۶' },
  { day: 7, coins: 500, xp: 250, label: 'روز ۷ · طلایی' },
] as const;

export interface WheelSlice {
  id: string;
  label: string;
  coins: number;
  xp: number;
  color: string;
  text: string;
}

export const WHEEL_SLICES: WheelSlice[] = [
  { id: 'c50', label: '۵۰ سکه', coins: 50, xp: 10, color: '#1e293b', text: '#e2e8f0' },
  { id: 'c120', label: '۱۲۰ سکه', coins: 120, xp: 20, color: '#0e7490', text: '#f0f9ff' },
  { id: 'xp100', label: '۱۰۰ XP', coins: 25, xp: 100, color: '#6d28d9', text: '#f5f3ff' },
  { id: 'c200', label: '۲۰۰ سکه', coins: 200, xp: 30, color: '#b45309', text: '#fffbeb' },
  { id: 'c80', label: '۸۰ سکه', coins: 80, xp: 15, color: '#065f46', text: '#ecfdf5' },
  { id: 'c350', label: '۳۵۰ سکه', coins: 350, xp: 50, color: '#be123c', text: '#fff1f2' },
  { id: 'xp180', label: '۱۸۰ XP', coins: 40, xp: 180, color: '#4338ca', text: '#eef2ff' },
  { id: 'jackpot', label: 'جک‌پات ۷۷۷!', coins: 777, xp: 150, color: '#facc15', text: '#18181b' },
];

export const RANK_TITLES = [
  'تازه‌وارد',
  'مبارز کوچه',
  'شکارچی شوت',
  'ستاره میدان',
  'پهلوان آتش',
  'سلطان استادیوم',
  'سیمرغ زرین',
  'اسطوره آتش‌میدان',
] as const;

export function getLevelInfo(totalXp: number): {
  level: number;
  title: string;
  currentXp: number;
  nextXp: number;
  progress: number;
} {
  let level = 1;
  let rem = Math.max(0, Math.floor(totalXp));
  let need = 100;
  while (rem >= need && level < 99) {
    rem -= need;
    level++;
    need = Math.round(100 + (level - 1) * 55);
  }
  const titleIdx = Math.min(RANK_TITLES.length - 1, Math.floor((level - 1) / 3));
  return {
    level,
    title: RANK_TITLES[titleIdx],
    currentXp: rem,
    nextXp: need,
    progress: Math.min(100, (rem / need) * 100),
  };
}

export const LOOT_CRATE_COST = 180;

export interface LeagueTier {
  id: 'bronze' | 'silver' | 'gold' | 'diamond' | 'master' | 'legend';
  name: string;
  minMmr: number;
  maxMmr: number;
  color: string;
  bg: string;
  border: string;
}

export const LEAGUE_TIERS: LeagueTier[] = [
  { id: 'bronze', name: 'برنز', minMmr: 0, maxMmr: 849, color: '#d97706', bg: 'rgba(217,119,6,0.16)', border: 'rgba(217,119,6,0.45)' },
  { id: 'silver', name: 'نقره', minMmr: 850, maxMmr: 1149, color: '#cbd5e1', bg: 'rgba(203,213,225,0.16)', border: 'rgba(203,213,225,0.45)' },
  { id: 'gold', name: 'طلا', minMmr: 1150, maxMmr: 1449, color: '#facc15', bg: 'rgba(250,204,21,0.16)', border: 'rgba(250,204,21,0.55)' },
  { id: 'diamond', name: 'الماس', minMmr: 1450, maxMmr: 1799, color: '#38bdf8', bg: 'rgba(56,189,248,0.18)', border: 'rgba(56,189,248,0.6)' },
  { id: 'master', name: 'مستر', minMmr: 1800, maxMmr: 2199, color: '#c084fc', bg: 'rgba(192,132,252,0.18)', border: 'rgba(192,132,252,0.6)' },
  { id: 'legend', name: 'اسطوره', minMmr: 2200, maxMmr: 9999, color: '#fb7185', bg: 'rgba(251,113,133,0.2)', border: 'rgba(251,113,133,0.65)' },
];

export function getLeagueInfo(mmr: number): {
  tier: LeagueTier;
  nextTier: LeagueTier | null;
  progress: number;
} {
  const safe = Math.max(0, Math.floor(mmr));
  let idx = 0;
  for (let i = 0; i < LEAGUE_TIERS.length; i++) {
    if (safe >= LEAGUE_TIERS[i].minMmr) idx = i;
  }
  const tier = LEAGUE_TIERS[idx];
  const nextTier = LEAGUE_TIERS[idx + 1] ?? null;
  const progress = nextTier
    ? Math.min(100, Math.max(0, ((safe - tier.minMmr) / (nextTier.minMmr - tier.minMmr)) * 100))
    : 100;
  return { tier, nextTier, progress };
}

export interface BattlePassTier {
  tier: number;
  reqLevel: number;
  label: string;
  coins: number;
  xp: number;
  highlight?: boolean;
}

export const BATTLE_PASS_TIERS: BattlePassTier[] = [
  { tier: 1, reqLevel: 1, label: 'شروع فصل', coins: 100, xp: 25 },
  { tier: 2, reqLevel: 2, label: 'کوله سکه', coins: 140, xp: 40 },
  { tier: 3, reqLevel: 3, label: 'جایزه آتشین', coins: 180, xp: 60 },
  { tier: 4, reqLevel: 5, label: 'صندوق ستاره', coins: 240, xp: 85, highlight: true },
  { tier: 5, reqLevel: 7, label: 'گنجینه نخبگان', coins: 320, xp: 110 },
  { tier: 6, reqLevel: 10, label: 'پاداش استاد', coins: 450, xp: 150, highlight: true },
  { tier: 7, reqLevel: 14, label: 'تاج قهرمانی', coins: 650, xp: 220, highlight: true },
];

export function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function generateRandomId(prefix: string, bytesLen = 12): string {
  try {
    const arr = new Uint8Array(bytesLen);
    crypto.getRandomValues(arr);
    const hex = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${prefix}_${hex}`;
  } catch {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export const CUP_ROUND_NAMES = ['یک‌چهارم نهایی', 'نیمه‌نهایی', 'فینال بزرگ جام'] as const;

export interface SavedStats {
  playerId: string;
  playerToken: string;
  playerName: string;
  mmr: number;
  xp: number;
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  fastestShotKmh: number;
  bestSurvivalRally: number;
  totalGoals: number;
  cupsWon: number;
  coins: number;
  dailyStreak: number;
  lastDailyClaim: string;
  lastFreeSpinDay: string;
  lastFreeCrateDay: string;
  battlePassClaimed: number[];
  unlockedArenas: ArenaId[];
  unlockedSkins: StrikerSkinId[];
  unlockedBalls: BallSkinId[];
  unlockedTrails: TrailId[];
  unlockedGoalFx: GoalFxId[];
  equippedArena: ArenaId;
  equippedSkin: StrikerSkinId;
  equippedBall: BallSkinId;
  equippedTrail: TrailId;
  equippedGoalFx: GoalFxId;
  upgrades: Record<UpgradeId, number>;
  missionProgress: Record<MissionId, number>;
  missionClaimed: MissionId[];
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
  survivalHits: number;
  survivalLives: number;
  cupRound: number;
  cupCompleted: boolean;
  p1DashReady: number;
  p2DashReady: number;
  p1Super: number;
  p2Super: number;
  p1SuperActive: boolean;
  p2SuperActive: boolean;
  p1Frozen: boolean;
  p2Frozen: boolean;
  p1FireReady: boolean;
  p2FireReady: boolean;
  p1MegaTimer: number;
  p2MegaTimer: number;
  p1WallTimer: number;
  p2WallTimer: number;
  p1SpeedTimer: number;
  p2SpeedTimer: number;
  p1CurveTimer: number;
  p2CurveTimer: number;
  slowMoTimer: number;
  goalCallout: string | null;
  comboBonusCoins: number;
  newRecord: boolean;
  banner: ActivePowerUpBanner | null;
  audioMode: AudioMode;
  sfxEnabled: boolean;
  matchFastestKmh: number;
  lastMatchCoins: number;
  lastMatchXp: number;
  lastMatchMmrDelta: number;
  unclaimedMissions: number;
  onlineRole: 'p1' | 'p2' | null;
  onlineOpponentName: string;
  onlinePingMs: number;
  onlineEmote: { id: number; role: 'p1' | 'p2'; text: string } | null;
  feverMode: boolean;
  stats: SavedStats;
}

export const ARENA = {
  WIDTH: 14,
  HALF_W: 7,
  LENGTH: 24,
  HALF_L: 12,
  GOAL_WIDTH: 5.0,
  GOAL_HALF_W: 2.5,
  GOAL_DEPTH: 1.9,
  WALL_HEIGHT: 1.15,
  BALL_RADIUS: 0.52,
  PADDLE_RADIUS: 0.94,
  PADDLE_MEGA_RADIUS: 1.34,
  CENTER_GAP: 0.15,
  CORNER_BEVEL: 1.35,
  BASE_BALL_SPEED: 16.5,
  MAX_BALL_SPEED: 39.0,
  FIRE_SHOT_SPEED: 37.0,
  DASH_COOLDOWN: 2.8,
  DASH_DURATION: 0.19,
  MEGA_DURATION: 7.0,
  ICE_DURATION: 3.2,
  SLOWMO_DURATION: 4.0,
  CURVE_DURATION: 6.5,
  MATCH_SECONDS: 90,
} as const;

export const POWERUP_META: Record<
  PowerUpType,
  { label: string; short: string; colorHex: number; cssColor: string }
> = {
  fire: { label: 'شوت آتشین', short: 'آتشین', colorHex: 0xff5a1f, cssColor: '#ff5a1f' },
  ice: { label: 'یخ‌زدگی حریف', short: 'یخی', colorHex: 0x38bdf8, cssColor: '#38bdf8' },
  mega: { label: 'سپر غول‌پیکر', short: 'سپر بزرگ', colorHex: 0xa855f7, cssColor: '#a855f7' },
  multiball: { label: 'دو توپ همزمان', short: 'دوتایی', colorHex: 0xfacc15, cssColor: '#facc15' },
  lightning: { label: 'سرعت صاعقه', short: 'صاعقه', colorHex: 0x06b6d4, cssColor: '#06b6d4' },
  wall: { label: 'سپر دروازه', short: 'دیوار', colorHex: 0x10b981, cssColor: '#10b981' },
  slowmo: { label: 'اسلوموشن زمان', short: 'کندزمان', colorHex: 0x818cf8, cssColor: '#818cf8' },
  curve: { label: 'شوت هوشمند لیزری', short: 'هوشمند', colorHex: 0xf43f5e, cssColor: '#f43f5e' },
};

export const CREATOR_INFO = {
  name: 'دانیال عبدالهی',
  email: 'daniyl1391kerman@gmail.com',
} as const;

const STATS_KEY = 'solar_striker_save_v2';

function defaultMissionProgress(): Record<MissionId, number> {
  return {
    goals_5: 0,
    fire_3: 0,
    speed_125: 0,
    super_2: 0,
    rally_8: 0,
    play_online: 0,
    win_cup: 0,
  };
}

export function getDefaultStats(): SavedStats {
  return {
    playerId: generateRandomId('pl', 10),
    playerToken: generateRandomId('tk', 18),
    playerName: 'پهلوان ایران',
    mmr: 1000,
    xp: 0,
    wins: 0,
    losses: 0,
    streak: 0,
    bestStreak: 0,
    fastestShotKmh: 0,
    bestSurvivalRally: 0,
    totalGoals: 0,
    cupsWon: 0,
    coins: 320,
    dailyStreak: 0,
    lastDailyClaim: '',
    lastFreeSpinDay: '',
    lastFreeCrateDay: '',
    battlePassClaimed: [],
    unlockedArenas: ['desert'],
    unlockedSkins: ['striker'],
    unlockedBalls: ['solar'],
    unlockedTrails: ['solar'],
    unlockedGoalFx: ['volcano'],
    equippedArena: 'desert',
    equippedSkin: 'striker',
    equippedBall: 'solar',
    equippedTrail: 'solar',
    equippedGoalFx: 'volcano',
    upgrades: { power: 1, speed: 1, charge: 1 },
    missionProgress: defaultMissionProgress(),
    missionClaimed: [],
  };
}

export function loadSavedStats(): SavedStats {
  const def = getDefaultStats();
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) {
      persistSavedStats(def);
      return def;
    }
    const p = JSON.parse(raw) as Partial<SavedStats>;
    const up = p.upgrades as Partial<Record<UpgradeId, number>> | undefined;
    const mp = p.missionProgress as Partial<Record<MissionId, number>> | undefined;
    const hasValidId = typeof p.playerId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(p.playerId);
    const hasValidToken = typeof p.playerToken === 'string' && p.playerToken.length >= 16 && p.playerToken.length <= 128;
    const loaded: SavedStats = {
      playerId: hasValidId ? (p.playerId as string) : def.playerId,
      playerToken: hasValidToken ? (p.playerToken as string) : def.playerToken,
      playerName: typeof p.playerName === 'string' && p.playerName.trim() ? p.playerName.trim().slice(0, 16) : def.playerName,
      mmr: typeof p.mmr === 'number' && Number.isFinite(p.mmr) ? Math.max(0, Math.min(5000, Math.round(p.mmr))) : def.mmr,
      xp: Number(p.xp) || 0,
      wins: Number(p.wins) || 0,
      losses: Number(p.losses) || 0,
      streak: Number(p.streak) || 0,
      bestStreak: Number(p.bestStreak) || 0,
      fastestShotKmh: Number(p.fastestShotKmh) || 0,
      bestSurvivalRally: Number(p.bestSurvivalRally) || 0,
      totalGoals: Number(p.totalGoals) || 0,
      cupsWon: Number(p.cupsWon) || 0,
      coins:
        typeof p.coins === 'number' && Number.isFinite(p.coins)
          ? Math.max(0, Math.floor(p.coins))
          : def.coins,
      dailyStreak: Number(p.dailyStreak) || 0,
      lastDailyClaim: typeof p.lastDailyClaim === 'string' ? p.lastDailyClaim : '',
      lastFreeSpinDay: typeof p.lastFreeSpinDay === 'string' ? p.lastFreeSpinDay : '',
      lastFreeCrateDay: typeof p.lastFreeCrateDay === 'string' ? p.lastFreeCrateDay : '',
      battlePassClaimed: Array.isArray(p.battlePassClaimed)
        ? p.battlePassClaimed.filter((n): n is number => typeof n === 'number')
        : [],
      unlockedArenas: Array.isArray(p.unlockedArenas) && p.unlockedArenas.length ? p.unlockedArenas : ['desert'],
      unlockedSkins: Array.isArray(p.unlockedSkins) && p.unlockedSkins.length ? p.unlockedSkins : ['striker'],
      unlockedBalls: Array.isArray(p.unlockedBalls) && p.unlockedBalls.length ? p.unlockedBalls : ['solar'],
      unlockedTrails: Array.isArray(p.unlockedTrails) && p.unlockedTrails.length ? p.unlockedTrails : ['solar'],
      unlockedGoalFx: Array.isArray(p.unlockedGoalFx) && p.unlockedGoalFx.length ? p.unlockedGoalFx : ['volcano'],
      equippedArena: p.equippedArena || 'desert',
      equippedSkin: p.equippedSkin || 'striker',
      equippedBall: p.equippedBall || 'solar',
      equippedTrail: p.equippedTrail || 'solar',
      equippedGoalFx: p.equippedGoalFx || 'volcano',
      upgrades: {
        power: Math.max(1, Math.min(5, Number(up?.power) || 1)),
        speed: Math.max(1, Math.min(5, Number(up?.speed) || 1)),
        charge: Math.max(1, Math.min(5, Number(up?.charge) || 1)),
      },
      missionProgress: {
        goals_5: Number(mp?.goals_5) || 0,
        fire_3: Number(mp?.fire_3) || 0,
        speed_125: Number(mp?.speed_125) || 0,
        super_2: Number(mp?.super_2) || 0,
        rally_8: Number(mp?.rally_8) || 0,
        play_online: Number(mp?.play_online) || 0,
        win_cup: Number(mp?.win_cup) || 0,
      },
      missionClaimed: Array.isArray(p.missionClaimed) ? p.missionClaimed : [],
    };
    if (!hasValidId || !hasValidToken) persistSavedStats(loaded);
    return loaded;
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

export function countUnclaimedMissions(stats: SavedStats): number {
  let n = 0;
  for (const m of MISSIONS) {
    if (!stats.missionClaimed.includes(m.id) && (stats.missionProgress[m.id] || 0) >= m.target) {
      n++;
    }
  }
  return n;
}
