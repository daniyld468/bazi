import React, { useMemo, useState } from 'react';
import {
  Box,
  Check,
  Coins,
  Crown,
  Flame,
  Gift,
  Lock,
  MoveHorizontal,
  Play,
  ShoppingBag,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type { SolarStrikerEngine } from '../game/engine';
import {
  GameSnapshot,
  getTodayKey,
  LOOT_CRATE_COST,
  RARITY_META,
  Rarity,
  SHOP_ARENAS,
  SHOP_BALLS,
  SHOP_GOAL_FX,
  SHOP_SKINS,
  SHOP_TRAILS,
  SHOP_UPGRADES,
} from '../game/types';

export type ShopTab = 'arenas' | 'skins' | 'balls' | 'fx' | 'upgrades';

interface CrateResult {
  category: 'skin' | 'ball' | 'arena' | 'trail' | 'goalFx' | 'jackpot';
  name: string;
  rarity: Rarity;
  swatch: string;
  coinsBonus?: number;
  xpBonus?: number;
}

const CATEGORY_FA: Record<CrateResult['category'], string> = {
  skin: 'اسکین قهرمان جدید',
  ball: 'توپ سه‌بعدی جدید',
  arena: 'استادیوم جدید',
  trail: 'دنباله نوری جدید',
  goalFx: 'افکت انفجار گل جدید',
  jackpot: 'گنجینه ویژه سکه',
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

  const freeCrateReady = snap.stats.lastFreeCrateDay !== getTodayKey();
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
    if (shopTab === 'skins') return { name: equippedHero.name, rarity: equippedHero.rarity, label: 'قهرمان فعال' };
    if (shopTab === 'arenas') return { name: equippedArena.name, rarity: equippedArena.rarity, label: 'استادیوم فعال' };
    if (shopTab === 'balls') return { name: equippedBall.name, rarity: equippedBall.rarity, label: 'توپ فعال' };
    return { name: equippedBall.name, rarity: equippedBall.rarity, label: 'نمایش زنده افکت' };
  }, [shopTab, equippedHero, equippedArena, equippedBall]);

  const showcaseRarity = RARITY_META[showcaseMeta.rarity];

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

  return (
    <div className="fixed inset-0 z-50 flex flex-row pointer-events-none" dir="ltr">
      {/* LEFT 52%: Open Live 3D Turntable Stage (pointer-events-none so user can drag directly on WebGL canvas!) */}
      <div className="relative flex-1 min-w-[44%] flex flex-col justify-between p-3 sm:p-4 pointer-events-none" dir="rtl">
        {/* Top Stage Badge */}
        <div className="flex items-start justify-between gap-2">
          <div
            className="inline-flex items-center gap-2 px-3 py-1.5 border border-white/15 text-white shadow-xl"
            style={{ backgroundColor: 'rgba(8, 10, 18, 0.86)', borderRadius: 12 }}
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: showcaseRarity.color, boxShadow: `0 0 10px ${showcaseRarity.color}` }}
            />
            <div className="flex flex-col leading-tight">
              <span className="text-[10px] font-bold text-zinc-400">{showcaseMeta.label}</span>
              <span className="text-xs sm:text-sm font-black whitespace-nowrap">{showcaseMeta.name}</span>
            </div>
            <span
              className="text-[10px] font-black px-2 py-0.5 rounded-md whitespace-nowrap"
              style={{ color: showcaseRarity.color, backgroundColor: showcaseRarity.bg }}
            >
              {showcaseRarity.label}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="pointer-events-auto min-h-[44px] px-3.5 rounded-xl border border-white/20 text-xs font-black text-white hover:bg-white/15 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xl"
            style={{ backgroundColor: 'rgba(10, 12, 22, 0.9)' }}
          >
            <X className="w-4 h-4" />
            <span>خروج</span>
          </button>
        </div>

        {/* Bottom Stage Interactive Controls */}
        <div className="flex flex-col items-start gap-2">
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold text-cyan-200 border border-cyan-400/25"
            style={{ backgroundColor: 'rgba(6, 18, 28, 0.78)' }}
          >
            <MoveHorizontal className="w-3.5 h-3.5" />
            <span>برای چرخش ۳۶۰ درجه روی مدل بکش</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={() => engine?.previewShowroomFx()}
              className="min-h-[44px] px-3.5 rounded-xl border border-amber-400/50 text-amber-200 hover:bg-amber-400/20 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-lg"
              style={{ backgroundColor: 'rgba(30, 18, 8, 0.9)' }}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>اجرای افکت زنده</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCrate}
              className="min-h-[44px] px-3.5 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-lg transition-transform active:scale-95"
              style={{
                background: freeCrateReady
                  ? 'linear-gradient(135deg, #facc15 0%, #f97316 100%)'
                  : 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)',
                color: freeCrateReady ? '#09090b' : '#ffffff',
              }}
            >
              <Box className="w-4 h-4" />
              <span>{freeCrateReady ? 'جعبه رایگان امروز!' : `جعبه شانسی · ${LOOT_CRATE_COST}`}</span>
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT 48%: Split-Stage Locker & Shop Panel */}
      <div
        dir="rtl"
        className="pointer-events-auto relative w-[52%] sm:w-[48%] max-w-[540px] h-full flex flex-col border-l border-amber-400/25 shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'rgba(8, 10, 18, 0.97)',
          paddingRight: 'env(safe-area-inset-right)',
          boxShadow: '-14px 0 44px rgba(0,0,0,0.7)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-l from-amber-400 via-fuchsia-500 to-cyan-400 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-zinc-950 shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-white truncate">رختکن و فروشگاه</h2>
              <p className="text-[10px] text-zinc-400 truncate">مقایسه و انتخاب فوری تجهیزات</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenRewards}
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
              { id: 'arenas', label: 'زمین' },
              { id: 'balls', label: 'توپ' },
              { id: 'fx', label: 'افکت' },
              { id: 'upgrades', label: 'ارتقا' },
            ] as Array<{ id: ShopTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setShopTab(tab.id)}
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

        {feedback && (
          <div className="mx-3 mt-2 px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/45 text-[11px] font-bold text-rose-200 text-center shrink-0">
            {feedback}
          </div>
        )}

        {/* Scrollable Cards */}
        <div className="flex-1 overflow-y-auto p-2.5 sm:p-3 grid grid-cols-2 gap-2">
          {/* SKINS with Stat Delta Comparison */}
          {shopTab === 'skins' &&
            SHOP_SKINS.map((item) => {
              const owned = snap.stats.unlockedSkins.includes(item.id);
              const equipped = snap.stats.equippedSkin === item.id;
              const rar = RARITY_META[item.rarity];
              const dPower = item.stats.power - equippedHero.stats.power;
              const dAgility = item.stats.agility - equippedHero.stats.agility;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (owned && !equipped) engine?.buyOrEquipSkin(item.id);
                  }}
                  className="p-2.5 rounded-2xl border flex flex-col gap-2 cursor-pointer"
                  style={{
                    borderColor: equipped ? '#22d3ee' : rar.border,
                    background: equipped
                      ? 'linear-gradient(160deg, rgba(8,47,73,0.75), rgba(10,14,24,0.98))'
                      : 'linear-gradient(160deg, rgba(22,26,40,0.9), rgba(10,12,20,0.98))',
                    boxShadow: equipped ? '0 0 18px rgba(34,211,238,0.22)' : 'none',
                  }}
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-black">
                    <span className="inline-flex items-center gap-0.5" style={{ color: rar.color }}>
                      {item.rarity === 'legendary' && <Crown className="w-3 h-3" />}
                      {rar.label}
                    </span>
                    <span className="text-zinc-400">{item.tag}</span>
                  </div>

                  <div
                    className="h-14 rounded-xl border border-white/15 relative overflow-hidden flex items-end justify-center pb-1"
                    style={{ background: item.swatch }}
                  >
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-white/10" />
                    <span className="relative text-xs font-black text-white">{item.name}</span>
                  </div>

                  <div className="space-y-1">
                    {[
                      { k: 'قدرت', v: item.stats.power, d: dPower, c: '#f97316' },
                      { k: 'چابکی', v: item.stats.agility, d: dAgility, c: '#22d3ee' },
                    ].map((st) => (
                      <div key={st.k} className="flex items-center gap-1.5">
                        <span className="text-[10px] text-zinc-400 w-7 shrink-0">{st.k}</span>
                        <div className="flex-1 h-1.5 rounded-full bg-black/70 overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${st.v}%`, backgroundColor: st.c }} />
                        </div>
                        {!equipped && st.d !== 0 && (
                          <span
                            className={`text-[9px] font-black tabular-nums w-6 text-left ${
                              st.d > 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {st.d > 0 ? `+${st.d}` : st.d}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const ok = engine?.buyOrEquipSkin(item.id);
                      if (!ok) onNotice('سکه کافی نیست! جعبه یا گردونه را امتحان کن.');
                    }}
                    className={`mt-auto min-h-[38px] w-full rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                      equipped
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : owned
                          ? 'bg-white/15 text-white hover:bg-white/25'
                          : snap.stats.coins >= item.price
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
                        <span className="tabular-nums">{item.price}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}

          {/* ARENAS */}
          {shopTab === 'arenas' &&
            SHOP_ARENAS.map((item) => {
              const owned = snap.stats.unlockedArenas.includes(item.id);
              const equipped = snap.stats.equippedArena === item.id;
              const rar = RARITY_META[item.rarity];
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (owned && !equipped) engine?.buyOrEquipArena(item.id);
                  }}
                  className="p-2.5 rounded-2xl border flex flex-col gap-2 cursor-pointer"
                  style={{
                    borderColor: equipped ? '#facc15' : rar.border,
                    background: equipped
                      ? 'linear-gradient(160deg, rgba(66,32,6,0.72), rgba(10,12,20,0.98))'
                      : 'linear-gradient(160deg, rgba(22,26,40,0.9), rgba(10,12,20,0.98))',
                  }}
                >
                  <span className="text-[10px] font-black inline-flex items-center gap-1" style={{ color: rar.color }}>
                    {item.rarity === 'legendary' && <Crown className="w-3 h-3" />}
                    {rar.label}
                  </span>
                  <div
                    className="h-16 rounded-xl border border-white/15 relative overflow-hidden flex items-end p-2"
                    style={{ background: item.swatch }}
                  >
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <span className="relative text-xs font-black text-white">{item.name}</span>
                  </div>
                  <p className="text-[10px] text-zinc-400 leading-snug line-clamp-2">{item.subtitle}</p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const ok = engine?.buyOrEquipArena(item.id);
                      if (!ok) onNotice('سکه کافی نیست!');
                    }}
                    className={`mt-auto min-h-[38px] w-full rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                      equipped
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : owned
                          ? 'bg-white/15 text-white hover:bg-white/25'
                          : snap.stats.coins >= item.price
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
                        <span className="tabular-nums">{item.price}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}

          {/* BALLS */}
          {shopTab === 'balls' &&
            SHOP_BALLS.map((item) => {
              const owned = snap.stats.unlockedBalls.includes(item.id);
              const equipped = snap.stats.equippedBall === item.id;
              const rar = RARITY_META[item.rarity];
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (owned && !equipped) engine?.buyOrEquipBall(item.id);
                  }}
                  className="p-2.5 rounded-2xl border flex flex-col gap-2 cursor-pointer"
                  style={{
                    borderColor: equipped ? '#facc15' : rar.border,
                    background: 'linear-gradient(160deg, rgba(22,26,40,0.9), rgba(10,12,20,0.98))',
                  }}
                >
                  <span className="text-[10px] font-black" style={{ color: rar.color }}>
                    {rar.label}
                  </span>
                  <div className="h-14 rounded-xl bg-black/70 border border-white/10 flex items-center justify-center">
                    <div className="w-11 h-11 rounded-full" style={{ background: item.swatch, boxShadow: rar.glow }} />
                  </div>
                  <h3 className="text-xs font-black text-white truncate">{item.name}</h3>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const ok = engine?.buyOrEquipBall(item.id);
                      if (!ok) onNotice('سکه کافی نیست!');
                    }}
                    className={`mt-auto min-h-[38px] w-full rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                      equipped
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : owned
                          ? 'bg-white/15 text-white hover:bg-white/25'
                          : snap.stats.coins >= item.price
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
                        <span className="tabular-nums">{item.price}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}

          {/* FX */}
          {shopTab === 'fx' && (
            <>
              <div className="col-span-2 text-[11px] font-black text-cyan-300 flex items-center gap-1.5 pt-0.5">
                <Flame className="w-3.5 h-3.5" />
                <span>دنباله نوری توپ</span>
              </div>
              {SHOP_TRAILS.map((item) => {
                const owned = snap.stats.unlockedTrails.includes(item.id);
                const equipped = snap.stats.equippedTrail === item.id;
                const rar = RARITY_META[item.rarity];
                return (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-2xl border flex flex-col gap-1.5"
                    style={{
                      borderColor: equipped ? '#22d3ee' : rar.border,
                      background: 'linear-gradient(160deg, rgba(20,24,38,0.92), rgba(10,12,20,0.98))',
                    }}
                  >
                    <div className="h-7 rounded-lg bg-black/75 border border-white/10 flex items-center px-2">
                      <div className="h-2.5 w-full rounded-full" style={{ background: item.swatch }} />
                    </div>
                    <h3 className="text-[11px] font-black text-white truncate">{item.name}</h3>
                    <button
                      type="button"
                      onClick={() => {
                        const ok = engine?.buyOrEquipTrail(item.id);
                        if (ok) engine?.previewShowroomFx();
                        else onNotice('سکه کافی نیست!');
                      }}
                      className={`mt-auto min-h-[34px] w-full rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                        equipped
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : owned
                            ? 'bg-white/15 text-white hover:bg-white/25'
                            : snap.stats.coins >= item.price
                              ? 'bg-cyan-400 text-zinc-950'
                              : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {equipped ? 'فعال' : owned ? 'تست و انتخاب' : `${item.price}`}
                    </button>
                  </div>
                );
              })}

              <div className="col-span-2 text-[11px] font-black text-amber-300 flex items-center gap-1.5 pt-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>آتش‌بازی لحظه گل</span>
              </div>
              {SHOP_GOAL_FX.map((item) => {
                const owned = snap.stats.unlockedGoalFx.includes(item.id);
                const equipped = snap.stats.equippedGoalFx === item.id;
                const rar = RARITY_META[item.rarity];
                return (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-2xl border flex flex-col gap-1.5"
                    style={{
                      borderColor: equipped ? '#facc15' : rar.border,
                      background: 'linear-gradient(160deg, rgba(28,20,38,0.92), rgba(10,12,20,0.98))',
                    }}
                  >
                    <div className="h-9 rounded-lg border border-white/10" style={{ background: item.swatch }} />
                    <h3 className="text-[11px] font-black text-white truncate">{item.name}</h3>
                    <button
                      type="button"
                      onClick={() => {
                        const ok = engine?.buyOrEquipGoalFx(item.id);
                        if (ok) engine?.previewShowroomFx();
                        else onNotice('سکه کافی نیست!');
                      }}
                      className={`mt-auto min-h-[34px] w-full rounded-lg text-[10px] font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
                        equipped
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : owned
                            ? 'bg-white/15 text-white hover:bg-white/25'
                            : snap.stats.coins >= item.price
                              ? 'bg-amber-400 text-zinc-950'
                              : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {equipped ? 'فعال' : owned ? 'تست و انتخاب' : `${item.price}`}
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

      {/* Animated Loot Crate Reveal Overlay */}
      {cratePhase !== 'closed' && crateResult && (
        <div
          dir="rtl"
          className="pointer-events-auto fixed inset-0 z-[70] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(5, 6, 12, 0.88)' }}
          onClick={() => {
            if (cratePhase === 'revealed') setCratePhase('closed');
          }}
        >
          <div
            className="w-full max-w-sm p-6 rounded-3xl border text-center flex flex-col items-center gap-4 shadow-2xl"
            style={{
              backgroundColor: 'rgba(12, 14, 26, 0.98)',
              borderColor: RARITY_META[crateResult.rarity].border,
              boxShadow: RARITY_META[crateResult.rarity].glow,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {cratePhase === 'opening' ? (
              <>
                <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-amber-400 via-orange-500 to-fuchsia-600 flex items-center justify-center animate-bounce shadow-2xl">
                  <Box className="w-12 h-12 text-white" />
                </div>
                <p className="text-lg font-black text-amber-300">در حال باز کردن جعبه…</p>
              </>
            ) : (
              <>
                <span
                  className="text-xs font-black px-3 py-1 rounded-full"
                  style={{
                    color: RARITY_META[crateResult.rarity].color,
                    backgroundColor: RARITY_META[crateResult.rarity].bg,
                    border: `1px solid ${RARITY_META[crateResult.rarity].border}`,
                  }}
                >
                  {RARITY_META[crateResult.rarity].label}
                </span>
                <div
                  className="w-28 h-20 rounded-2xl border-2 border-white/30 shadow-2xl"
                  style={{ background: crateResult.swatch }}
                />
                <div>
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
                  className="min-h-[46px] w-full rounded-2xl bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950 text-sm font-black cursor-pointer"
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
