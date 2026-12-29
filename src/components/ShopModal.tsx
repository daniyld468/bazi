import React, { useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Crown,
  Eye,
  Flame,
  Gift,
  Lock,
  MoveHorizontal,
  Play,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import type { SolarStrikerEngine } from '../game/engine';
import {
  DealCategory,
  HERO_ART,
  TREASURE_CHEST_ART,
  getDailyDeal,
} from '../game/shopArt';
import {
  ArenaId,
  BallSkinId,
  GameSnapshot,
  GoalFxId,
  LOOT_CRATE_COST,
  RARITY_META,
  Rarity,
  SHOP_ARENAS,
  SHOP_BALLS,
  SHOP_GOAL_FX,
  SHOP_SKINS,
  SHOP_TRAILS,
  SHOP_UPGRADES,
  StrikerSkinId,
  TrailId,
  getTodayKey,
} from '../game/types';
import { ArenaArt, BallArt, GoalFxArt, TrailArt } from './ShopVisuals';

export type ShopTab = 'arenas' | 'skins' | 'balls' | 'fx' | 'upgrades';

interface CrateResult {
  category: 'skin' | 'ball' | 'arena' | 'trail' | 'goalFx' | 'jackpot';
  name: string;
  rarity: Rarity;
  swatch: string;
  coinsBonus?: number;
  xpBonus?: number;
}

interface PreviewSelection {
  category: DealCategory;
  id: string;
  name: string;
  rarity: Rarity;
  owned: boolean;
}

const CATEGORY_FA: Record<CrateResult['category'], string> = {
  skin: 'اسکین قهرمان جدید',
  ball: 'توپ سه‌بعدی جدید',
  arena: 'استادیوم جدید',
  trail: 'دنباله نوری جدید',
  goalFx: 'افکت انفجار گل جدید',
  jackpot: 'گنجینه ویژه سکه',
};

const DEAL_TAB_MAP: Record<DealCategory, ShopTab> = {
  skin: 'skins',
  arena: 'arenas',
  ball: 'balls',
  trail: 'fx',
  goalFx: 'fx',
};

const DEAL_CATEGORY_FA: Record<DealCategory, string> = {
  skin: 'قهرمان',
  arena: 'استادیوم',
  ball: 'توپ و نور',
  trail: 'دنباله نوری',
  goalFx: 'افکت گل',
};

interface ShopModalProps {
  snap: GameSnapshot;
  shopTab: ShopTab;
  setShopTab: (tab: ShopTab) => void;
  engine: SolarStrikerEngine | null;
  feedback: string | null;
  onNotice: (msg: string) => void;
  onClose: () => void;
  onOpenRewards: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  snap,
  shopTab,
  setShopTab,
  engine,
  feedback,
  onNotice,
  onClose,
  onOpenRewards,
}) => {
  const [cratePhase, setCratePhase] = useState<'closed' | 'opening' | 'revealed'>('closed');
  const [crateResult, setCrateResult] = useState<CrateResult | null>(null);
  const [previewItem, setPreviewItem] = useState<PreviewSelection | null>(null);

  const todayKey = getTodayKey();
  const freeCrateReady = snap.stats.lastFreeCrateDay !== todayKey;

  const dailyDeal = useMemo(
    () =>
      getDailyDeal(todayKey, {
        skins: snap.stats.unlockedSkins,
        arenas: snap.stats.unlockedArenas,
        balls: snap.stats.unlockedBalls,
        trails: snap.stats.unlockedTrails,
        goalFx: snap.stats.unlockedGoalFx,
      }),
    [
      todayKey,
      snap.stats.unlockedSkins,
      snap.stats.unlockedArenas,
      snap.stats.unlockedBalls,
      snap.stats.unlockedTrails,
      snap.stats.unlockedGoalFx,
    ],
  );

  const equippedHero = useMemo(
    () => SHOP_SKINS.find((s) => s.id === snap.stats.equippedSkin) ?? SHOP_SKINS[0],
    [snap.stats.equippedSkin],
  );
  const equippedArena = useMemo(
    () => SHOP_ARENAS.find((a) => a.id === snap.stats.equippedArena) ?? SHOP_ARENAS[0],
    [snap.stats.equippedArena],
  );
  const equippedBall = useMemo(
    () => SHOP_BALLS.find((b) => b.id === snap.stats.equippedBall) ?? SHOP_BALLS[0],
    [snap.stats.equippedBall],
  );

  const showcaseMeta = useMemo(() => {
    if (previewItem) {
      return {
        name: previewItem.name,
        rarity: previewItem.rarity,
        label: previewItem.owned ? 'پیش‌نمایش ۳بعدی' : 'پیش‌نمایش زنده (قفلی)',
        isPreview: true,
      };
    }
    if (shopTab === 'skins') {
      return { name: equippedHero.name, rarity: equippedHero.rarity, label: 'قهرمان فعال', isPreview: false };
    }
    if (shopTab === 'arenas') {
      return { name: equippedArena.name, rarity: equippedArena.rarity, label: 'استادیوم فعال', isPreview: false };
    }
    if (shopTab === 'balls') {
      return { name: equippedBall.name, rarity: equippedBall.rarity, label: 'توپ و نور فعال', isPreview: false };
    }
    return { name: equippedBall.name, rarity: equippedBall.rarity, label: 'نمایش زنده افکت', isPreview: false };
  }, [previewItem, shopTab, equippedHero, equippedArena, equippedBall]);

  const showcaseRarity = RARITY_META[showcaseMeta.rarity];

  const handleClose = () => {
    engine?.clearShopPreview();
    setPreviewItem(null);
    onClose();
  };

  const resetPreview = () => {
    engine?.clearShopPreview();
    setPreviewItem(null);
  };

  const triggerPreview = (
    category: DealCategory,
    id: string,
    name: string,
    rarity: Rarity,
    owned: boolean,
  ) => {
    setPreviewItem({ category, id, name, rarity, owned });
    if (category === 'skin') engine?.setShopPreview({ skin: id as StrikerSkinId });
    else if (category === 'arena') engine?.setShopPreview({ arena: id as ArenaId });
    else if (category === 'ball') engine?.setShopPreview({ ball: id as BallSkinId });
    else if (category === 'trail') {
      engine?.setShopPreview({ trail: id as TrailId });
      engine?.previewShowroomFx(undefined, id as TrailId);
    } else if (category === 'goalFx') {
      engine?.setShopPreview({ goalFx: id as GoalFxId });
      engine?.previewShowroomFx(id as GoalFxId, undefined);
    }
  };

  const handleDealPreview = () => {
    if (!dailyDeal) return;
    const targetTab = DEAL_TAB_MAP[dailyDeal.category];
    setShopTab(targetTab);
    let rar: Rarity = 'rare';
    if (dailyDeal.category === 'skin') rar = SHOP_SKINS.find((i) => i.id === dailyDeal.id)?.rarity ?? 'rare';
    else if (dailyDeal.category === 'arena') rar = SHOP_ARENAS.find((i) => i.id === dailyDeal.id)?.rarity ?? 'rare';
    else if (dailyDeal.category === 'ball') rar = SHOP_BALLS.find((i) => i.id === dailyDeal.id)?.rarity ?? 'rare';
    else if (dailyDeal.category === 'trail') rar = SHOP_TRAILS.find((i) => i.id === dailyDeal.id)?.rarity ?? 'rare';
    else if (dailyDeal.category === 'goalFx') rar = SHOP_GOAL_FX.find((i) => i.id === dailyDeal.id)?.rarity ?? 'rare';
    triggerPreview(dailyDeal.category, dailyDeal.id, dailyDeal.name, rar, false);
  };

  const handleDealBuy = () => {
    if (!dailyDeal || !engine) return;
    let ok = false;
    if (dailyDeal.category === 'skin') ok = engine.buyOrEquipSkin(dailyDeal.id as StrikerSkinId, dailyDeal.dealPrice);
    else if (dailyDeal.category === 'arena') ok = engine.buyOrEquipArena(dailyDeal.id as ArenaId, dailyDeal.dealPrice);
    else if (dailyDeal.category === 'ball') ok = engine.buyOrEquipBall(dailyDeal.id as BallSkinId, dailyDeal.dealPrice);
    else if (dailyDeal.category === 'trail') ok = engine.buyOrEquipTrail(dailyDeal.id as TrailId, dailyDeal.dealPrice);
    else if (dailyDeal.category === 'goalFx') ok = engine.buyOrEquipGoalFx(dailyDeal.id as GoalFxId, dailyDeal.dealPrice);
    if (!ok) {
      onNotice(`سکه کافی نیست! پیشنهاد ویژه امروز ${dailyDeal.dealPrice} سکه است.`);
    } else {
      setPreviewItem(null);
      engine.previewShowroomFx();
    }
  };

  const getPriceFor = (category: DealCategory, id: string, basePrice: number) => {
    if (dailyDeal && dailyDeal.category === category && dailyDeal.id === id) {
      return { price: dailyDeal.dealPrice, isDeal: true, original: dailyDeal.originalPrice };
    }
    return { price: basePrice, isDeal: false, original: basePrice };
  };

  const handleOpenCrate = () => {
    if (!engine || cratePhase === 'opening') return;
    const isPaid = !freeCrateReady;
    const res = engine.openLootCrate(isPaid);
    if (!res) {
      onNotice(`سکه کافی نیست! برای جعبه شانسی ${LOOT_CRATE_COST} سکه لازم است.`);
      return;
    }
    setCrateResult(res);
    setCratePhase('opening');
    window.setTimeout(() => {
      setCratePhase('revealed');
    }, 950);
  };

  const renderCratePreviewArt = (res: CrateResult) => {
    if (res.category === 'skin') {
      const match = SHOP_SKINS.find((s) => s.name === res.name);
      if (match) {
        return (
          <img
            src={HERO_ART[match.id]}
            alt={match.name}
            referrerPolicy="no-referrer"
            className="w-32 h-36 rounded-2xl object-cover object-top border-2 border-white/30 shadow-2xl"
          />
        );
      }
    }
    if (res.category === 'ball') {
      const match = SHOP_BALLS.find((b) => b.name === res.name);
      if (match) return <BallArt ballId={match.id} size={112} />;
    }
    if (res.category === 'arena') {
      const match = SHOP_ARENAS.find((a) => a.name === res.name);
      if (match) {
        return (
          <div className="w-44 h-24 rounded-2xl overflow-hidden border-2 border-white/30 shadow-2xl">
            <ArenaArt arenaId={match.id} />
          </div>
        );
      }
    }
    if (res.category === 'trail') {
      const match = SHOP_TRAILS.find((t) => t.name === res.name);
      if (match) {
        return (
          <div className="w-44 h-20 rounded-2xl bg-black/70 border border-white/20 flex items-center justify-center p-2">
            <TrailArt trailId={match.id} className="w-full h-14" />
          </div>
        );
      }
    }
    if (res.category === 'goalFx') {
      const match = SHOP_GOAL_FX.find((g) => g.name === res.name);
      if (match) {
        return (
          <div className="w-44 h-24 rounded-2xl bg-black/70 border border-white/20 flex items-center justify-center p-2">
            <GoalFxArt fxId={match.id} className="w-full h-20" />
          </div>
        );
      }
    }
    return (
      <img
        src={TREASURE_CHEST_ART}
        alt="گنجینه ویژه"
        referrerPolicy="no-referrer"
        className="w-36 h-28 rounded-2xl object-cover border-2 border-amber-300/60 shadow-2xl"
      />
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-row pointer-events-none" dir="ltr">
      {/* LEFT 48%: Open Live 3D Turntable Stage (pointer-events-none so user can drag directly on WebGL canvas!) */}
      <div className="relative flex-1 min-w-[44%] flex flex-col justify-between p-3 sm:p-4 pointer-events-none" dir="rtl">
        {/* Top Stage Badge */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col items-start gap-1.5">
            <div
              className="inline-flex items-center gap-2 px-3 py-1.5 border text-white shadow-xl"
              style={{
                backgroundColor: 'rgba(8, 10, 18, 0.9)',
                borderColor: showcaseMeta.isPreview ? 'rgba(34,211,238,0.65)' : 'rgba(255,255,255,0.18)',
                borderRadius: 12,
              }}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: showcaseRarity.color, boxShadow: `0 0 10px ${showcaseRarity.color}` }}
              />
              <div className="flex flex-col leading-tight">
                <span className="text-[10px] font-bold text-cyan-200 inline-flex items-center gap-1">
                  {showcaseMeta.isPreview && <Eye className="w-3 h-3" />}
                  {showcaseMeta.label}
                </span>
                <span className="text-xs sm:text-sm font-black whitespace-nowrap">{showcaseMeta.name}</span>
              </div>
              <span
                className="text-[10px] font-black px-2 py-0.5 rounded-md whitespace-nowrap"
                style={{ color: showcaseRarity.color, backgroundColor: showcaseRarity.bg }}
              >
                {showcaseRarity.label}
              </span>
            </div>

            {previewItem && (
              <button
                type="button"
                onClick={resetPreview}
                className="pointer-events-auto min-h-[32px] px-2.5 rounded-lg border border-white/20 text-[10px] font-black text-zinc-200 hover:text-white hover:bg-white/15 inline-flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'rgba(10, 14, 24, 0.9)' }}
              >
                <RotateCcw className="w-3 h-3" />
                <span>برگشت به انتخاب من</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="pointer-events-auto min-h-[44px] px-3.5 rounded-xl border border-white/20 text-xs font-black text-white hover:bg-white/15 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xl"
            style={{ backgroundColor: 'rgba(10, 12, 22, 0.92)' }}
          >
            <X className="w-4 h-4" />
            <span>خروج</span>
          </button>
        </div>

        {/* Bottom Stage Interactive Controls */}
        <div className="flex flex-col items-start gap-2">
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold text-cyan-200 border border-cyan-400/25"
            style={{ backgroundColor: 'rgba(6, 18, 28, 0.82)' }}
          >
            <MoveHorizontal className="w-3.5 h-3.5" />
            <span>برای چرخش ۳۶۰ درجه روی مدل بکش</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={() => engine?.previewShowroomFx()}
              className="min-h-[46px] px-3.5 rounded-xl border border-amber-400/55 text-amber-200 hover:bg-amber-400/20 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-lg"
              style={{ backgroundColor: 'rgba(30, 18, 8, 0.92)' }}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>اجرای افکت زنده</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCrate}
              className="min-h-[46px] pl-3.5 pr-1.5 py-1 rounded-xl text-xs font-black inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-xl transition-transform active:scale-95 border"
              style={{
                background: freeCrateReady
                  ? 'linear-gradient(135deg, #facc15 0%, #f97316 100%)'
                  : 'linear-gradient(135deg, #6d28d9 0%, #be185d 100%)',
                borderColor: freeCrateReady ? '#fef08a' : 'rgba(244,114,182,0.55)',
                color: freeCrateReady ? '#09090b' : '#ffffff',
              }}
            >
              <div className="w-9 h-9 rounded-lg overflow-hidden bg-black/40 border border-white/25 shrink-0">
                <img
                  src={TREASURE_CHEST_ART}
                  alt="صندوقچه شانسی"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex flex-col leading-tight text-right">
                <span>{freeCrateReady ? 'صندوقچه رایگان!' : 'صندوقچه شانسی'}</span>
                <span className="text-[10px] opacity-85 tabular-nums">
                  {freeCrateReady ? 'هدیه امروز آماده است' : `${LOOT_CRATE_COST} سکه`}
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT 52%: Redesigned Visual Shop & Locker Panel */}
      <div
        dir="rtl"
        className="pointer-events-auto relative w-[54%] sm:w-[50%] max-w-[560px] h-full flex flex-col border-l border-amber-400/25 shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'rgba(8, 10, 18, 0.97)',
          paddingRight: 'env(safe-area-inset-right)',
          boxShadow: '-14px 0 44px rgba(0,0,0,0.72)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-l from-amber-400 via-teal-400 to-cyan-400 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-zinc-950 shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-white truncate">رختکن و فروشگاه آتش‌میدان</h2>
              <p className="text-[10px] text-zinc-400 truncate">روی هر آیتم بزن تا زنده روی زمین ۳بعدی ببینی</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                resetPreview();
                onOpenRewards();
              }}
              className="min-h-[38px] px-2.5 rounded-xl border border-fuchsia-400/45 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 text-fuchsia-200 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Gift className="w-3.5 h-3.5" />
              <span>گردونه</span>
            </button>
            <div className="min-h-[38px] px-2.5 rounded-xl bg-amber-400/15 border border-amber-400/45 text-xs font-black text-amber-300 inline-flex items-center gap-1 tabular-nums">
              <Coins className="w-3.5 h-3.5" />
              <span>{snap.stats.coins}</span>
            </div>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="grid grid-cols-5 gap-1 p-1 mx-2.5 sm:mx-3 mt-2 rounded-xl bg-black/60 border border-white/10 shrink-0">
          {(
            [
              { id: 'skins', label: 'قهرمان' },
              { id: 'arenas', label: 'میدان' },
              { id: 'balls', label: 'توپ و نور' },
              { id: 'fx', label: 'افکت‌ها' },
              { id: 'upgrades', label: 'ارتقا' },
            ] as Array<{ id: ShopTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setShopTab(tab.id);
                setPreviewItem(null);
                engine?.clearShopPreview();
              }}
              className={`min-h-[36px] px-1 text-[11px] font-black rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                shopTab === tab.id
                  ? 'bg-gradient-to-l from-amber-300 to-amber-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Daily 25%-off Featured Deal Banner */}
        {dailyDeal && shopTab !== 'upgrades' && (
          <div
            onClick={handleDealPreview}
            className="mx-2.5 sm:mx-3 mt-2 p-2 rounded-2xl border border-amber-400/50 flex items-center gap-2.5 cursor-pointer shrink-0 transition-transform active:scale-[0.99]"
            style={{
              background:
                'linear-gradient(125deg, rgba(120,53,15,0.52) 0%, rgba(19,22,38,0.96) 58%, rgba(13,74,88,0.45) 100%)',
            }}
          >
            <div className="w-12 h-12 rounded-xl overflow-hidden bg-black/70 border border-amber-300/40 flex items-center justify-center shrink-0">
              {dailyDeal.category === 'skin' ? (
                <img
                  src={HERO_ART[dailyDeal.id as StrikerSkinId]}
                  alt={dailyDeal.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              ) : dailyDeal.category === 'arena' ? (
                <ArenaArt arenaId={dailyDeal.id as ArenaId} />
              ) : dailyDeal.category === 'ball' ? (
                <BallArt ballId={dailyDeal.id as BallSkinId} size={44} />
              ) : dailyDeal.category === 'trail' ? (
                <TrailArt trailId={dailyDeal.id as TrailId} className="w-full h-10" />
              ) : (
                <GoalFxArt fxId={dailyDeal.id as GoalFxId} className="w-full h-10" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-black text-amber-300">
                <Tag className="w-3 h-3 shrink-0" />
                <span>تخفیف ویژه امروز · {dailyDeal.discountPct}%</span>
              </div>
              <div className="text-xs font-black text-white truncate mt-0.5">
                {dailyDeal.name}{' '}
                <span className="text-[10px] font-bold text-zinc-400">
                  ({DEAL_CATEGORY_FA[dailyDeal.category]})
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-black tabular-nums mt-0.5">
                <span className="text-zinc-500 line-through">{dailyDeal.originalPrice}</span>
                <span className="text-emerald-300">{dailyDeal.dealPrice} سکه</span>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleDealBuy();
              }}
              className={`min-h-[36px] px-3 rounded-xl text-[11px] font-black shrink-0 cursor-pointer whitespace-nowrap ${
                snap.stats.coins >= dailyDeal.dealPrice
                  ? 'bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              خرید فوری
            </button>
          </div>
        )}

        {feedback && (
          <div className="mx-3 mt-2 px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/45 text-[11px] font-bold text-rose-200 text-center shrink-0">
            {feedback}
          </div>
        )}

        {/* Scrollable Visual Card Grid */}
        <div className="flex-1 overflow-y-auto p-2.5 sm:p-3 grid grid-cols-2 gap-2.5">
          {/* Online Cosmetic Rule Info Banner on Balls / FX / Skins */}
          {shopTab === 'balls' && (
            <div className="col-span-2 px-3 py-2 rounded-xl border border-cyan-400/30 bg-cyan-500/10 text-[10px] sm:text-[11px] leading-snug text-cyan-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                در مسابقه آنلاین، <strong className="text-amber-300">توپ و نور گران‌تر</strong> بین دو بازیکن انتخاب می‌شود و برای هر دو نفر یکسان نمایش داده می‌شود!
              </span>
            </div>
          )}
          {shopTab === 'skins' && (
            <div className="col-span-2 px-3 py-1.5 rounded-xl border border-teal-400/25 bg-teal-500/10 text-[10px] leading-snug text-teal-100 flex items-center gap-2">
              <Eye className="w-3.5 h-3.5 text-teal-300 shrink-0" />
              <span>در بازی آنلاین، ربات انتخابی هر بازیکن عیناً برای حریف هم نمایش داده می‌شود.</span>
            </div>
          )}

          {/* HERO ROBOTS (3D Studio Portrait Cards) */}
          {shopTab === 'skins' &&
            SHOP_SKINS.map((item) => {
              const owned = snap.stats.unlockedSkins.includes(item.id);
              const equipped = snap.stats.equippedSkin === item.id;
              const isPreviewed = previewItem?.category === 'skin' && previewItem.id === item.id;
              const rar = RARITY_META[item.rarity];
              const priceInfo = getPriceFor('skin', item.id, item.price);
              const dPower = item.stats.power - equippedHero.stats.power;
              const dAgility = item.stats.agility - equippedHero.stats.agility;
              const dAura = item.stats.aura - equippedHero.stats.aura;
              return (
                <div
                  key={item.id}
                  onClick={() => triggerPreview('skin', item.id, item.name, item.rarity, owned)}
                  className="p-2 rounded-2xl border flex flex-col gap-1.5 cursor-pointer transition-all"
                  style={{
                    borderColor: isPreviewed ? '#22d3ee' : equipped ? '#10b981' : rar.border,
                    background: equipped
                      ? 'linear-gradient(160deg, rgba(6,78,59,0.45), rgba(10,14,24,0.98))'
                      : isPreviewed
                        ? 'linear-gradient(160deg, rgba(8,47,73,0.75), rgba(10,14,24,0.98))'
                        : 'linear-gradient(160deg, rgba(22,26,40,0.92), rgba(10,12,20,0.98))',
                    boxShadow: isPreviewed ? '0 0 20px rgba(34,211,238,0.28)' : equipped ? '0 0 14px rgba(16,185,129,0.2)' : 'none',
                  }}
                >
                  {/* Full-bleed Studio 3D Hero Portrait */}
                  <div
                    className="relative h-28 sm:h-32 w-full rounded-xl overflow-hidden border border-white/15"
                    style={{ background: item.swatch }}
                  >
                    <img
                      src={HERO_ART[item.id]}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-transparent" />

                    {/* Top corner minimal labels */}
                    <div className="absolute top-1.5 inset-x-1.5 flex items-center justify-between text-[9px] font-black">
                      <span
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/70"
                        style={{ color: rar.color }}
                      >
                        {item.rarity === 'legendary' && <Crown className="w-2.5 h-2.5" />}
                        {rar.label}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-black/70 text-zinc-200">{item.tag}</span>
                    </div>

                    {/* Bottom Name Overlay */}
                    <div className="absolute bottom-1.5 inset-x-2 text-right">
                      <div className="text-xs sm:text-sm font-black text-white leading-tight drop-shadow">
                        {item.name}
                      </div>
                      <div className="text-[9px] text-zinc-300 truncate">{item.subtitle}</div>
                    </div>
                  </div>

                  {/* Stat Bars with Comparison Delta */}
                  <div className="space-y-1 px-0.5 pt-0.5">
                    {[
                      { k: 'قدرت', v: item.stats.power, d: dPower, c: '#f97316' },
                      { k: 'چابکی', v: item.stats.agility, d: dAgility, c: '#22d3ee' },
                      { k: 'هاله', v: item.stats.aura, d: dAura, c: '#facc15' },
                    ].map((st) => (
                      <div key={st.k} className="flex items-center gap-1.5">
                        <span className="text-[9px] font-bold text-zinc-400 w-7 shrink-0">{st.k}</span>
                        <div className="flex-1 h-1.5 rounded-full bg-black/75 overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${st.v}%`, backgroundColor: st.c }} />
                        </div>
                        {!equipped && st.d !== 0 ? (
                          <span
                            className={`text-[9px] font-black tabular-nums w-6 text-left ${
                              st.d > 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {st.d > 0 ? `+${st.d}` : st.d}
                          </span>
                        ) : (
                          <span className="text-[9px] font-bold tabular-nums text-zinc-400 w-6 text-left">{st.v}</span>
                        )}
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const ok = engine?.buyOrEquipSkin(item.id, priceInfo.isDeal ? priceInfo.price : undefined);
                      if (!ok) {
                        onNotice('سکه کافی نیست! جعبه یا گردونه را امتحان کن.');
                      } else {
                        setPreviewItem(null);
                      }
                    }}
                    className={`mt-auto min-h-[38px] w-full rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                      equipped
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : owned
                          ? 'bg-white/15 text-white hover:bg-white/25'
                          : snap.stats.coins >= priceInfo.price
                            ? 'bg-gradient-to-l from-cyan-300 to-sky-400 text-zinc-950'
                            : 'bg-zinc-800/90 text-zinc-400'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>فعال</span>
                      </>
                    ) : owned ? (
                      <span>پوشیدن</span>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        {priceInfo.isDeal && (
                          <span className="line-through opacity-60 text-[10px] tabular-nums">{priceInfo.original}</span>
                        )}
                        <span className="tabular-nums">{priceInfo.price} سکه</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}

          {/* IRANIAN ARENAS (Layered SVG Artwork Cards) */}
          {shopTab === 'arenas' &&
            SHOP_ARENAS.map((item) => {
              const owned = snap.stats.unlockedArenas.includes(item.id);
              const equipped = snap.stats.equippedArena === item.id;
              const isPreviewed = previewItem?.category === 'arena' && previewItem.id === item.id;
              const rar = RARITY_META[item.rarity];
              const priceInfo = getPriceFor('arena', item.id, item.price);
              return (
                <div
                  key={item.id}
                  onClick={() => triggerPreview('arena', item.id, item.name, item.rarity, owned)}
                  className="p-2 rounded-2xl border flex flex-col gap-1.5 cursor-pointer transition-all"
                  style={{
                    borderColor: isPreviewed ? '#22d3ee' : equipped ? '#facc15' : rar.border,
                    background: equipped
                      ? 'linear-gradient(160deg, rgba(66,32,6,0.72), rgba(10,12,20,0.98))'
                      : 'linear-gradient(160deg, rgba(22,26,40,0.92), rgba(10,12,20,0.98))',
                  }}
                >
                  <div
                    className="relative h-24 rounded-xl border border-white/15 overflow-hidden"
                    style={{ background: item.swatch }}
                  >
                    <ArenaArt arenaId={item.id} />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                    <span
                      className="absolute top-1.5 right-1.5 text-[9px] font-black inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/70"
                      style={{ color: rar.color }}
                    >
                      {item.rarity === 'legendary' && <Crown className="w-2.5 h-2.5" />}
                      {rar.label}
                    </span>
                    <span className="absolute bottom-1.5 right-2 text-xs sm:text-sm font-black text-white drop-shadow">
                      {item.name}
                    </span>
                  </div>
                  <p className="text-[10px] text-zinc-300 leading-snug line-clamp-2 px-0.5">{item.subtitle}</p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const ok = engine?.buyOrEquipArena(item.id, priceInfo.isDeal ? priceInfo.price : undefined);
                      if (!ok) onNotice('سکه کافی نیست!');
                      else setPreviewItem(null);
                    }}
                    className={`mt-auto min-h-[38px] w-full rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                      equipped
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : owned
                          ? 'bg-white/15 text-white hover:bg-white/25'
                          : snap.stats.coins >= priceInfo.price
                            ? 'bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950'
                            : 'bg-zinc-800/90 text-zinc-400'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>فعال</span>
                      </>
                    ) : owned ? (
                      <span>انتخاب</span>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        {priceInfo.isDeal && (
                          <span className="line-through opacity-60 text-[10px] tabular-nums">{priceInfo.original}</span>
                        )}
                        <span className="tabular-nums">{priceInfo.price} سکه</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}

          {/* GLOWING PERSIAN GEMSTONE BALLS */}
          {shopTab === 'balls' &&
            SHOP_BALLS.map((item) => {
              const owned = snap.stats.unlockedBalls.includes(item.id);
              const equipped = snap.stats.equippedBall === item.id;
              const isPreviewed = previewItem?.category === 'ball' && previewItem.id === item.id;
              const rar = RARITY_META[item.rarity];
              const priceInfo = getPriceFor('ball', item.id, item.price);
              return (
                <div
                  key={item.id}
                  onClick={() => triggerPreview('ball', item.id, item.name, item.rarity, owned)}
                  className="p-2.5 rounded-2xl border flex flex-col gap-1.5 cursor-pointer transition-all"
                  style={{
                    borderColor: isPreviewed ? '#22d3ee' : equipped ? '#facc15' : rar.border,
                    background:
                      'radial-gradient(circle at 50% 25%, rgba(28,32,52,0.92), rgba(9,11,18,0.98) 72%)',
                  }}
                >
                  <div className="flex items-center justify-between text-[9px] font-black">
                    <span style={{ color: rar.color }}>{rar.label}</span>
                    {isPreviewed && <span className="text-cyan-300">روی زمین</span>}
                  </div>
                  <div className="h-24 rounded-xl bg-black/55 border border-white/10 flex items-center justify-center relative overflow-hidden">
                    <BallArt ballId={item.id} size={78} />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-white truncate">{item.name}</h3>
                    <p className="text-[9px] text-zinc-400 truncate mt-0.5">{item.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const ok = engine?.buyOrEquipBall(item.id, priceInfo.isDeal ? priceInfo.price : undefined);
                      if (!ok) onNotice('سکه کافی نیست!');
                      else setPreviewItem(null);
                    }}
                    className={`mt-auto min-h-[38px] w-full rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                      equipped
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : owned
                          ? 'bg-white/15 text-white hover:bg-white/25'
                          : snap.stats.coins >= priceInfo.price
                            ? 'bg-amber-400 text-zinc-950'
                            : 'bg-zinc-800/90 text-zinc-400'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>فعال</span>
                      </>
                    ) : owned ? (
                      <span>انتخاب</span>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        {priceInfo.isDeal && (
                          <span className="line-through opacity-60 text-[10px] tabular-nums">{priceInfo.original}</span>
                        )}
                        <span className="tabular-nums">{priceInfo.price} سکه</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}

          {/* COMET TRAILS & GOAL EXPLOSION FX */}
          {shopTab === 'fx' && (
            <>
              <div className="col-span-2 text-[11px] font-black text-cyan-300 flex items-center justify-between gap-1.5 pt-0.5">
                <span className="inline-flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5" />
                  <span>دنباله نوری توپ</span>
                </span>
                <span className="text-[9px] text-zinc-400 font-bold">در آنلاین، گران‌تر برای هر دو پخش می‌شود</span>
              </div>
              {SHOP_TRAILS.map((item) => {
                const owned = snap.stats.unlockedTrails.includes(item.id);
                const equipped = snap.stats.equippedTrail === item.id;
                const rar = RARITY_META[item.rarity];
                const priceInfo = getPriceFor('trail', item.id, item.price);
                return (
                  <div
                    key={item.id}
                    onClick={() => triggerPreview('trail', item.id, item.name, item.rarity, owned)}
                    className="p-2 rounded-2xl border flex flex-col gap-1.5 cursor-pointer"
                    style={{
                      borderColor: equipped ? '#22d3ee' : rar.border,
                      background: 'linear-gradient(160deg, rgba(20,24,38,0.92), rgba(10,12,20,0.98))',
                    }}
                  >
                    <div className="h-14 rounded-xl bg-black/75 border border-white/10 flex items-center justify-center px-1 overflow-hidden">
                      <TrailArt trailId={item.id} className="w-full h-12" />
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <h3 className="text-[11px] font-black text-white truncate">{item.name}</h3>
                      <span className="text-[9px] font-black shrink-0" style={{ color: rar.color }}>{rar.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const ok = engine?.buyOrEquipTrail(item.id, priceInfo.isDeal ? priceInfo.price : undefined);
                        if (ok) {
                          setPreviewItem(null);
                          engine?.previewShowroomFx();
                        } else {
                          onNotice('سکه کافی نیست!');
                        }
                      }}
                      className={`mt-auto min-h-[34px] w-full rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                        equipped
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : owned
                            ? 'bg-white/15 text-white hover:bg-white/25'
                            : snap.stats.coins >= priceInfo.price
                              ? 'bg-cyan-400 text-zinc-950'
                              : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {equipped ? 'فعال' : owned ? 'تست و انتخاب' : `${priceInfo.price} سکه`}
                    </button>
                  </div>
                );
              })}

              <div className="col-span-2 text-[11px] font-black text-amber-300 flex items-center gap-1.5 pt-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>آتش‌بازی لحظه گل</span>
              </div>
              {SHOP_GOAL_FX.map((item) => {
                const owned = snap.stats.unlockedGoalFx.includes(item.id);
                const equipped = snap.stats.equippedGoalFx === item.id;
                const rar = RARITY_META[item.rarity];
                const priceInfo = getPriceFor('goalFx', item.id, item.price);
                return (
                  <div
                    key={item.id}
                    onClick={() => triggerPreview('goalFx', item.id, item.name, item.rarity, owned)}
                    className="p-2 rounded-2xl border flex flex-col gap-1.5 cursor-pointer"
                    style={{
                      borderColor: equipped ? '#facc15' : rar.border,
                      background: 'linear-gradient(160deg, rgba(28,20,38,0.92), rgba(10,12,20,0.98))',
                    }}
                  >
                    <div className="h-16 rounded-xl bg-black/75 border border-white/10 flex items-center justify-center overflow-hidden">
                      <GoalFxArt fxId={item.id} className="w-full h-14" />
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <h3 className="text-[11px] font-black text-white truncate">{item.name}</h3>
                      <span className="text-[9px] font-black shrink-0" style={{ color: rar.color }}>{rar.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const ok = engine?.buyOrEquipGoalFx(item.id, priceInfo.isDeal ? priceInfo.price : undefined);
                        if (ok) {
                          setPreviewItem(null);
                          engine?.previewShowroomFx();
                        } else {
                          onNotice('سکه کافی نیست!');
                        }
                      }}
                      className={`mt-auto min-h-[34px] w-full rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                        equipped
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : owned
                            ? 'bg-white/15 text-white hover:bg-white/25'
                            : snap.stats.coins >= priceInfo.price
                              ? 'bg-amber-400 text-zinc-950'
                              : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {equipped ? 'فعال' : owned ? 'تست و انتخاب' : `${priceInfo.price} سکه`}
                    </button>
                  </div>
                );
              })}
            </>
          )}

          {/* UPGRADES */}
          {shopTab === 'upgrades' &&
            SHOP_UPGRADES.map((item) => {
              const lv = snap.stats.upgrades[item.id] || 1;
              const isMax = lv >= item.maxLevel;
              const price = item.basePrice + (lv - 1) * item.stepPrice;
              return (
                <div
                  key={item.id}
                  className="col-span-2 p-3 rounded-2xl border border-white/15 bg-white/5 flex items-center justify-between gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs sm:text-sm font-black text-white truncate">{item.name}</h3>
                      <span className="text-[10px] font-black tabular-nums" style={{ color: item.accent }}>
                        {lv}/{item.maxLevel}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-400 mt-0.5 truncate">{item.subtitle}</p>
                    <div className="mt-2 grid grid-cols-5 gap-1">
                      {Array.from({ length: item.maxLevel }).map((_, i) => (
                        <div
                          key={i}
                          className="h-2 rounded-full"
                          style={{ backgroundColor: i < lv ? item.accent : 'rgba(255,255,255,0.12)' }}
                        />
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isMax}
                    onClick={() => {
                      const ok = engine?.buyUpgrade(item.id);
                      if (!ok && !isMax) onNotice('سکه کافی نیست!');
                    }}
                    className={`min-h-[42px] px-3 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                      isMax
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 cursor-default'
                        : snap.stats.coins >= price
                          ? 'bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950'
                          : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {isMax ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>حداکثر</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-3.5 h-3.5" />
                        <span className="tabular-nums">{price} سکه</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
        </div>
      </div>

      {/* Animated Treasure Chest Reveal Overlay */}
      {cratePhase !== 'closed' && crateResult && (
        <div
          dir="rtl"
          className="pointer-events-auto fixed inset-0 z-[70] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(5, 6, 12, 0.9)' }}
          onClick={() => {
            if (cratePhase === 'revealed') setCratePhase('closed');
          }}
        >
          <div
            className="w-full max-w-sm p-6 rounded-3xl border text-center flex flex-col items-center gap-4 shadow-2xl relative overflow-hidden"
            style={{
              backgroundColor: 'rgba(12, 14, 26, 0.98)',
              borderColor: RARITY_META[crateResult.rarity].border,
              boxShadow: RARITY_META[crateResult.rarity].glow,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="pointer-events-none absolute -top-12 inset-x-0 h-44 opacity-35"
              style={{
                background: `radial-gradient(circle, ${RARITY_META[crateResult.rarity].color} 0%, transparent 70%)`,
              }}
            />

            {cratePhase === 'opening' ? (
              <>
                <div className="relative w-36 h-36 rounded-3xl overflow-hidden border-2 border-amber-300/70 animate-bounce shadow-2xl bg-black/60">
                  <img
                    src={TREASURE_CHEST_ART}
                    alt="در حال باز کردن صندوقچه"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="relative text-lg font-black text-amber-300">در حال باز کردن صندوقچه سلطنتی…</p>
              </>
            ) : (
              <>
                <span
                  className="relative text-xs font-black px-3 py-1 rounded-full"
                  style={{
                    color: RARITY_META[crateResult.rarity].color,
                    backgroundColor: RARITY_META[crateResult.rarity].bg,
                    border: `1px solid ${RARITY_META[crateResult.rarity].border}`,
                  }}
                >
                  {RARITY_META[crateResult.rarity].label}
                </span>
                <div className="relative flex items-center justify-center">
                  {renderCratePreviewArt(crateResult)}
                </div>
                <div className="relative">
                  <p className="text-xs text-zinc-400 font-bold">{CATEGORY_FA[crateResult.category]}</p>
                  <h3 className="text-xl font-black text-white mt-0.5">{crateResult.name}</h3>
                  {crateResult.xpBonus && (
                    <p className="text-xs font-black text-emerald-300 mt-1 tabular-nums">
                      +{crateResult.xpBonus} تجربه جایزه ویژه!
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setCratePhase('closed')}
                  className="relative min-h-[46px] w-full rounded-2xl bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950 text-sm font-black cursor-pointer"
                >
                  عالیه، بریم بازی!
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
