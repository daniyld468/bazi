import React, { useState } from 'react';
import { Award, Check, Coins, Gift, Lock, Sparkles, X } from 'lucide-react';
import type { SolarStrikerEngine } from '../game/engine';
import {
  BATTLE_PASS_TIERS,
  DAILY_REWARDS,
  GameSnapshot,
  getLevelInfo,
  getTodayKey,
  WHEEL_SLICES,
} from '../game/types';

interface RewardsModalProps {
  snap: GameSnapshot;
  engine: SolarStrikerEngine | null;
  onClose: () => void;
}

type RewardsTab = 'daily' | 'pass' | 'wheel';

export const RewardsModal: React.FC<RewardsModalProps> = ({ snap, engine, onClose }) => {
  const [tab, setTab] = useState<RewardsTab>('daily');
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const today = getTodayKey();
  const dailyAvailable = snap.stats.lastDailyClaim !== today;
  const freeSpinAvailable = snap.stats.lastFreeSpinDay !== today;
  const activeDay = dailyAvailable ? (snap.stats.dailyStreak % 7) + 1 : snap.stats.dailyStreak || 1;
  const levelInfo = getLevelInfo(snap.stats.xp);
  const claimablePassCount = BATTLE_PASS_TIERS.filter(
    (t) => levelInfo.level >= t.reqLevel && !snap.stats.battlePassClaimed.includes(t.tier),
  ).length;

  const handleDailyClaim = () => {
    const res = engine?.claimDailyReward();
    if (res) {
      setResultMsg(`جایزه روز ${res.day}: +${res.coins} سکه و +${res.xp} تجربه گرفته شد!`);
    }
  };

  const handleClaimPass = (tier: number, coins: number) => {
    const ok = engine?.claimBattlePassTier(tier);
    if (ok) {
      setResultMsg(`جایزه مرحله ${tier} مسیر فصل دریافت شد! (+${coins} سکه)`);
    }
  };

  const handleSpin = (paid: boolean) => {
    if (spinning || !engine) return;
    const res = engine.spinWheel(paid);
    if (!res) {
      setResultMsg('سکه کافی نیست (۷۵ سکه لازم است).');
      return;
    }
    setSpinning(true);
    setResultMsg(null);
    const sliceAngle = 360 / WHEEL_SLICES.length;
    const targetMod = 360 - (res.sliceIndex * sliceAngle + sliceAngle / 2);
    const nextRot = rotation - (rotation % 360) + 360 * 6 + targetMod;
    setRotation(nextRot);
    window.setTimeout(() => {
      setSpinning(false);
      setResultMsg(`برنده شدی: ${res.label}! (+${res.coins} سکه · +${res.xp} تجربه)`);
    }, 3400);
  };

  const sliceAngle = 360 / WHEEL_SLICES.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4"
      style={{ backgroundColor: 'rgba(5, 6, 12, 0.85)' }}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-3xl border border-amber-400/40 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(12, 10, 22, 0.98)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-l from-amber-400 via-rose-500 to-fuchsia-500 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-amber-400" />
            <h2 className="text-sm sm:text-base font-black text-white">جوایز روزانه و مسیر فصل</h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-400/15 border border-amber-400/40 text-xs font-black text-amber-300 tabular-nums">
              <Coins className="w-3.5 h-3.5" />
              <span>{snap.stats.coins}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="w-9 h-9 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3 Compact Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 mx-4 mt-2.5 rounded-xl bg-black/55 border border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setTab('daily')}
            className={`min-h-[38px] rounded-lg text-xs font-black cursor-pointer whitespace-nowrap ${
              tab === 'daily' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
            }`}
          >
            پاداش ۷ روزه{dailyAvailable ? ' •' : ''}
          </button>
          <button
            type="button"
            onClick={() => setTab('pass')}
            className={`min-h-[38px] rounded-lg text-xs font-black cursor-pointer whitespace-nowrap ${
              tab === 'pass' ? 'bg-cyan-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
            }`}
          >
            مسیر فصل{claimablePassCount > 0 ? ` (${claimablePassCount})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setTab('wheel')}
            className={`min-h-[38px] rounded-lg text-xs font-black cursor-pointer whitespace-nowrap ${
              tab === 'wheel' ? 'bg-fuchsia-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
            }`}
          >
            گردونه شانس{freeSpinAvailable ? ' •' : ''}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
          {resultMsg && (
            <div className="px-3.5 py-2 rounded-xl bg-amber-400/20 border border-amber-300/60 text-xs font-black text-amber-200 text-center flex items-center justify-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{resultMsg}</span>
            </div>
          )}

          {tab === 'daily' && (
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/12 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-amber-300">پاداش ورود متوالی</span>
                <span className="text-[11px] text-zinc-400 tabular-nums">روز {activeDay} از ۷</span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {DAILY_REWARDS.map((r) => {
                  const claimed = !dailyAvailable && r.day <= snap.stats.dailyStreak;
                  const prevDone = dailyAvailable && r.day < activeDay;
                  const isToday = dailyAvailable && r.day === activeDay;
                  return (
                    <div
                      key={r.day}
                      className={`py-2.5 px-1 rounded-xl border text-center flex flex-col items-center justify-center gap-1 ${
                        isToday
                          ? 'border-amber-400 bg-amber-400/20 shadow-lg shadow-amber-500/20'
                          : claimed || prevDone
                            ? 'border-emerald-400/40 bg-emerald-500/15'
                            : 'border-white/10 bg-black/40'
                      }`}
                    >
                      <span className="text-[10px] text-zinc-300 font-bold">روز {r.day}</span>
                      {claimed || prevDone ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <span className="text-xs font-black text-amber-300 tabular-nums">{r.coins}</span>
                      )}
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={!dailyAvailable}
                onClick={handleDailyClaim}
                className={`w-full min-h-[46px] rounded-xl text-sm font-black cursor-pointer ${
                  dailyAvailable
                    ? 'bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950'
                    : 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/35 cursor-default'
                }`}
              >
                {dailyAvailable
                  ? `دریافت جایزه روز ${activeDay} (+${DAILY_REWARDS[activeDay - 1].coins} سکه)`
                  : 'جایزه امروز دریافت شده است ✓'}
              </button>
            </div>
          )}

          {tab === 'pass' && (
            <div className="space-y-3">
              <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-400/30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-cyan-300" />
                  <div>
                    <p className="text-xs font-black text-white">
                      سطح {levelInfo.level} · {levelInfo.title}
                    </p>
                    <p className="text-[10px] text-zinc-300 tabular-nums">
                      {levelInfo.currentXp} / {levelInfo.nextXp} تجربه تا سطح بعد
                    </p>
                  </div>
                </div>
                <div className="w-32 sm:w-44 h-2.5 rounded-full bg-black/60 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-cyan-300 to-sky-500"
                    style={{ width: `${levelInfo.progress}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {BATTLE_PASS_TIERS.map((t) => {
                  const claimed = snap.stats.battlePassClaimed.includes(t.tier);
                  const unlocked = levelInfo.level >= t.reqLevel;
                  return (
                    <div
                      key={t.tier}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                        t.highlight
                          ? 'border-amber-400/45 bg-amber-500/10'
                          : 'border-white/12 bg-white/[0.04]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-white">
                            مرحله {t.tier}: {t.label}
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-400 tabular-nums mt-0.5">
                          نیاز: سطح {t.reqLevel} · +{t.coins} سکه · +{t.xp} تجربه
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!unlocked || claimed}
                        onClick={() => handleClaimPass(t.tier, t.coins)}
                        className={`min-h-[38px] px-3 rounded-xl text-[11px] font-black shrink-0 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                          claimed
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 cursor-default'
                            : unlocked
                              ? 'bg-amber-400 text-zinc-950'
                              : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                        }`}
                      >
                        {claimed ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>گرفته شد</span>
                          </>
                        ) : unlocked ? (
                          <span>دریافت</span>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>قفل</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'wheel' && (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-5 p-2">
              <div className="relative w-44 h-44 sm:w-48 sm:h-48 shrink-0">
                <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 w-0 h-0 border-l-[10px] border-l-transparent border-r-[10px] border-r-transparent border-t-[16px] border-t-amber-300 drop-shadow-lg" />
                <svg
                  viewBox="0 0 200 200"
                  className="w-full h-full rounded-full border-4 border-amber-400/80 shadow-2xl"
                  style={{
                    transform: `rotate(${rotation}deg)`,
                    transition: spinning ? 'transform 3.3s cubic-bezier(0.16, 0.85, 0.22, 1)' : 'none',
                  }}
                >
                  {WHEEL_SLICES.map((s, i) => {
                    const a0 = ((i * sliceAngle - 90) * Math.PI) / 180;
                    const a1 = (((i + 1) * sliceAngle - 90) * Math.PI) / 180;
                    const x0 = 100 + 98 * Math.cos(a0);
                    const y0 = 100 + 98 * Math.sin(a0);
                    const x1 = 100 + 98 * Math.cos(a1);
                    const y1 = 100 + 98 * Math.sin(a1);
                    const mid = i * sliceAngle + sliceAngle / 2;
                    return (
                      <g key={s.id}>
                        <path
                          d={`M 100 100 L ${x0} ${y0} A 98 98 0 0 1 ${x1} ${y1} Z`}
                          fill={s.color}
                          stroke="rgba(255,255,255,0.22)"
                          strokeWidth="1.2"
                        />
                        <text
                          x="100"
                          y="30"
                          fill={s.text}
                          fontSize="10.5"
                          fontWeight="800"
                          textAnchor="middle"
                          transform={`rotate(${mid} 100 100)`}
                        >
                          {s.label}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="100" cy="100" r="16" fill="#0f172a" stroke="#facc15" strokeWidth="3" />
                  <text x="100" y="104" fill="#facc15" fontSize="10" fontWeight="900" textAnchor="middle">
                    ★
                  </text>
                </svg>
              </div>

              <div className="flex flex-col items-center sm:items-start gap-3 text-center sm:text-right">
                <h3 className="text-base font-black text-fuchsia-200">گردونه شانس جایزه بزرگ ۷۷۷</h3>
                <p className="text-xs text-zinc-400 max-w-[230px] leading-relaxed">
                  هر روز یک چرخش کاملاً رایگان داری. شانس بردن ۷۷۷ سکه و امتیاز تجربه ویژه!
                </p>
                <button
                  type="button"
                  disabled={spinning || (!freeSpinAvailable && snap.stats.coins < 75)}
                  onClick={() => handleSpin(!freeSpinAvailable)}
                  className={`min-h-[48px] px-6 rounded-2xl text-sm font-black cursor-pointer whitespace-nowrap ${
                    spinning
                      ? 'bg-zinc-700 text-zinc-300'
                      : freeSpinAvailable
                        ? 'bg-gradient-to-l from-fuchsia-400 via-rose-400 to-amber-300 text-zinc-950'
                        : snap.stats.coins >= 75
                          ? 'bg-amber-400 hover:bg-amber-300 text-zinc-950'
                          : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                  }`}
                >
                  {spinning
                    ? 'در حال چرخش…'
                    : freeSpinAvailable
                      ? 'چرخش رایگان امروز!'
                      : 'چرخاندن دوباره (۷۵ سکه)'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
