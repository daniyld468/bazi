import heroPahlavan from '../assets/images/hero_pahlavan_1798537546297.jpg';
import heroSepahbod from '../assets/images/hero_sepahbod_1798537546004.jpg';
import heroSimorgh from '../assets/images/hero_simorgh_1798537548497.jpg';
import heroRostam from '../assets/images/hero_rostam_1798537547398.jpg';
import shopTreasureChest from '../assets/images/shop_treasure_chest_1798537547067.jpg';
import shopIranCup from '../assets/images/shop_iran_cup_1798537547978.jpg';
import {
  ArenaId,
  BallSkinId,
  GoalFxId,
  SHOP_ARENAS,
  SHOP_BALLS,
  SHOP_GOAL_FX,
  SHOP_SKINS,
  SHOP_TRAILS,
  StrikerSkinId,
  TrailId,
} from './types';

export const HERO_ART: Record<StrikerSkinId, string> = {
  striker: heroPahlavan,
  samurai: heroSepahbod,
  valkyrie: heroSimorgh,
  titan: heroRostam,
};

export const TREASURE_CHEST_ART = shopTreasureChest;
export const IRAN_CUP_ART = shopIranCup;

export type DealCategory = 'skin' | 'arena' | 'ball' | 'trail' | 'goalFx';

export interface DailyDealInfo {
  category: DealCategory;
  id: string;
  name: string;
  originalPrice: number;
  dealPrice: number;
  discountPct: number;
}

export function getDailyDeal(
  dateKey: string,
  owned: {
    skins: StrikerSkinId[];
    arenas: ArenaId[];
    balls: BallSkinId[];
    trails: TrailId[];
    goalFx: GoalFxId[];
  },
): DailyDealInfo | null {
  const pool: Array<{ category: DealCategory; id: string; name: string; price: number }> = [];
  for (const s of SHOP_SKINS) {
    if (s.price > 0 && !owned.skins.includes(s.id)) {
      pool.push({ category: 'skin', id: s.id, name: s.name, price: s.price });
    }
  }
  for (const a of SHOP_ARENAS) {
    if (a.price > 0 && !owned.arenas.includes(a.id)) {
      pool.push({ category: 'arena', id: a.id, name: a.name, price: a.price });
    }
  }
  for (const b of SHOP_BALLS) {
    if (b.price > 0 && !owned.balls.includes(b.id)) {
      pool.push({ category: 'ball', id: b.id, name: b.name, price: b.price });
    }
  }
  for (const t of SHOP_TRAILS) {
    if (t.price > 0 && !owned.trails.includes(t.id)) {
      pool.push({ category: 'trail', id: t.id, name: t.name, price: t.price });
    }
  }
  for (const g of SHOP_GOAL_FX) {
    if (g.price > 0 && !owned.goalFx.includes(g.id)) {
      pool.push({ category: 'goalFx', id: g.id, name: g.name, price: g.price });
    }
  }
  if (pool.length === 0) return null;

  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const chosen = pool[hash % pool.length];
  const discountPct = 25;
  const dealPrice = Math.max(40, Math.round((chosen.price * (100 - discountPct)) / 100 / 5) * 5);
  return {
    category: chosen.category,
    id: chosen.id,
    name: chosen.name,
    originalPrice: chosen.price,
    dealPrice,
    discountPct,
  };
}
