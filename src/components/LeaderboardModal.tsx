import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Download,
  Globe,
  RefreshCw,
  Server,
  ShieldCheck,
  Trophy,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import type { SolarStrikerEngine } from '../game/engine';
import {
  checkServerHealth,
  clearSavedServerUrl,
  fetchLeaderboard,
  getSavedServerUrl,
  LeaderboardEntry,
  LeaderboardSort,
  ServerHealth,
  setSavedServerUrl,
  submitLeaderboardScore,
} from '../game/netClient';
import { GameSnapshot, SHOP_SKINS } from '../game/types';

interface LeaderboardModalProps {
  snap: GameSnapshot;
  engine: SolarStrikerEngine | null;
  initialView?: 'board' | 'server';
  onClose: () => void;
}

const SORT_TABS: Array<{ id: LeaderboardSort; label: string }> = [
  { id: 'mmr', label: 'امتیاز لیگ' },
  { id: 'wins', label: 'بیشترین برد' },
  { id: 'survival', label: 'رکورد بقا' },
  { id: 'speed', label: 'تندترین شوت' },
];

function getMetricValue(entry: LeaderboardEntry, sort: LeaderboardSort): string {
  if (sort === 'wins') return `${entry.wins} برد`;
  if (sort === 'survival') return `${entry.bestSurvival} دفاع`;
  if (sort === 'speed') return `${entry.fastestShotKmh} km/h`;
  return `${entry.mmr} MMR`;
}

function getSkinSwatch(skinId: string): string {
  return SHOP_SKINS.find((s) => s.id === skinId)?.swatch ?? SHOP_SKINS[0].swatch;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  snap,
  engine,
  initialView = 'board',
  onClose,
}) => {
  const [view, setView] = useState<'board' | 'server'>(initialView);
  const [sort, setSort] = useState<LeaderboardSort>('mmr');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [me, setMe] = useState<LeaderboardEntry | null>(null);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [offlineErr, setOfflineErr] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Iran VPS Server Config state
  const [vpsInput, setVpsInput] = useState(() => getSavedServerUrl());
  const [activeServerLabel, setActiveServerLabel] = useState(() => getSavedServerUrl() || 'سرور پیش‌فرض برنامه');
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [testing, setTesting] = useState(false);
  const [serverMsg, setServerMsg] = useState<string | null>(null);

  const loadBoard = useCallback(
    async (sortKey: LeaderboardSort) => {
      setLoading(true);
      setOfflineErr(false);
      const res = await fetchLeaderboard(sortKey, snap.stats.playerId);
      setLoading(false);
      if (!res) {
        setOfflineErr(true);
        setEntries([]);
        setMe(null);
        return;
      }
      setEntries(res.entries);
      setMe(res.me);
      setTotalPlayers(res.totalPlayers);
    },
    [snap.stats.playerId],
  );

  useEffect(() => {
    void loadBoard(sort);
  }, [loadBoard, sort]);

  const handleSubmitMine = async () => {
    if (!engine || submitting) return;
    setSubmitting(true);
    setSyncMsg(null);
    const res = await submitLeaderboardScore(engine.getLeaderboardPayload());
    setSubmitting(false);
    if (!res.ok) {
      setSyncMsg(res.error || 'خطا در ثبت رکورد.');
      return;
    }
    setSyncMsg(`ثبت شد! رتبه فعلی تو: #${res.rank ?? 1} از ${res.totalPlayers ?? 1}`);
    void loadBoard(sort);
  };

  const handleTestServer = async () => {
    setTesting(true);
    setServerMsg(null);
    const h = await checkServerHealth(vpsInput.trim() || undefined);
    setTesting(false);
    setHealth(h);
    if (!h) {
      setServerMsg('اتصال به این آدرس برقرار نشد. آدرس دامنه یا IP و پورت را بررسی کن.');
    } else {
      setServerMsg(`اتصال برقرار شد! پینگ ${h.latencyMs}ms · ${h.playersRanked} بازیکن ثبت‌شده`);
    }
  };

  const handleSaveServer = async () => {
    const clean = vpsInput.trim();
    setSavedServerUrl(clean);
    setActiveServerLabel(clean || 'سرور پیش‌فرض برنامه');
    setServerMsg(clean ? 'آدرس سرور VPS ایران ذخیره شد.' : 'به سرور پیش‌فرض برنامه برگشتی.');
    await loadBoard(sort);
  };

  const handleResetServer = async () => {
    clearSavedServerUrl();
    setVpsInput('');
    setActiveServerLabel('سرور پیش‌فرض برنامه');
    setHealth(null);
    setServerMsg('اتصال به سرور پیش‌فرض بازگردانده شد.');
    await loadBoard(sort);
  };

  const top3 = entries.slice(0, 3);
  const rest = entries.slice(3);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4"
      style={{ backgroundColor: 'rgba(5, 6, 12, 0.85)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-3xl border border-cyan-400/35 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(9, 12, 22, 0.98)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-l from-cyan-400 via-amber-400 to-rose-500 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-white truncate">جدول رده‌بندی و سرور ایران</h2>
              <p className="text-[10px] text-zinc-400 truncate">
                {activeServerLabel} · {totalPlayers} قهرمان
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setView(view === 'board' ? 'server' : 'board')}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                view === 'server'
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              <span>{view === 'server' ? 'بازگشت به جدول' : 'تنظیم سرور VPS'}</span>
            </button>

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

        {view === 'board' ? (
          <>
            {/* Sort Tabs + Sync Action */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-1 bg-black/55 p-1 rounded-xl border border-white/10">
                {SORT_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSort(t.id)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-black cursor-pointer whitespace-nowrap ${
                      sort === t.id ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void loadBoard(sort)}
                  aria-label="بروزرسانی"
                  className="min-h-[36px] px-2.5 rounded-xl border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10 inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>تازه‌سازی</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmitMine}
                  className="min-h-[36px] px-3 rounded-xl bg-gradient-to-l from-cyan-400 to-sky-500 text-zinc-950 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{submitting ? 'در حال ثبت…' : 'ثبت رکورد من'}</span>
                </button>
              </div>
            </div>

            {syncMsg && (
              <div className="mx-4 mt-2 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs font-bold text-emerald-200 text-center shrink-0">
                {syncMsg}
              </div>
            )}

            {/* List Body */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
              {loading ? (
                <div className="py-10 text-center text-xs font-bold text-zinc-400">در حال دریافت جدول قهرمانان…</div>
              ) : offlineErr ? (
                <div className="py-8 text-center space-y-2">
                  <WifiOff className="w-8 h-8 text-rose-400 mx-auto" />
                  <p className="text-sm font-black text-white">سرور لیدربورد در دسترس نیست</p>
                  <p className="text-xs text-zinc-400">
                    از دکمه «تنظیم سرور VPS» آدرس سرور ایران یا شبکه محلی را بررسی کن.
                  </p>
                </div>
              ) : entries.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Crown className="w-9 h-9 text-amber-400 mx-auto" />
                  <p className="text-sm font-black text-white">هنوز رکوردی ثبت نشده است</p>
                  <p className="text-xs text-zinc-400">
                    اولین قهرمان این جدول باش! روی «ثبت رکورد من» بزن یا یک مسابقه تمام کن.
                  </p>
                </div>
              ) : (
                <>
                  {/* Top-3 Podium */}
                  <div className="grid grid-cols-3 gap-2">
                    {top3.map((e, i) => {
                      const colors =
                        i === 0
                          ? { border: 'rgba(250,204,21,0.75)', bg: 'rgba(250,204,21,0.12)', text: '#facc15' }
                          : i === 1
                            ? { border: 'rgba(203,213,225,0.6)', bg: 'rgba(203,213,225,0.1)', text: '#e2e8f0' }
                            : { border: 'rgba(217,119,6,0.6)', bg: 'rgba(217,119,6,0.12)', text: '#f59e0b' };
                      return (
                        <div
                          key={e.playerId}
                          className="p-2.5 rounded-2xl border flex flex-col items-center text-center gap-1"
                          style={{ borderColor: colors.border, backgroundColor: colors.bg }}
                        >
                          <div className="flex items-center gap-1 text-xs font-black" style={{ color: colors.text }}>
                            <Crown className="w-3.5 h-3.5" />
                            <span>#{e.rank}</span>
                          </div>
                          <div
                            className="w-8 h-8 rounded-full border border-white/25"
                            style={{ background: getSkinSwatch(e.skin) }}
                          />
                          <span className="text-xs font-black text-white truncate max-w-full">{e.name}</span>
                          <span className="text-[10px] font-bold text-zinc-300">{e.league}</span>
                          <span className="text-xs font-black tabular-nums" style={{ color: colors.text }}>
                            {getMetricValue(e, sort)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Remaining Rows */}
                  {rest.length > 0 && (
                    <div className="space-y-1.5">
                      {rest.map((e) => {
                        const isMe = e.playerId === snap.stats.playerId;
                        return (
                          <div
                            key={e.playerId}
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                              isMe
                                ? 'border-cyan-400/60 bg-cyan-500/15'
                                : 'border-white/10 bg-white/[0.03]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-xs font-black text-zinc-400 w-7 tabular-nums">#{e.rank}</span>
                              <div
                                className="w-6 h-6 rounded-full border border-white/20 shrink-0"
                                style={{ background: getSkinSwatch(e.skin) }}
                              />
                              <span className="text-xs font-bold text-white truncate">{e.name}</span>
                              <span className="text-[10px] text-zinc-400 whitespace-nowrap">
                                {e.league} · Lv.{e.level}
                              </span>
                            </div>
                            <span className="text-xs font-black text-amber-300 tabular-nums whitespace-nowrap">
                              {getMetricValue(e, sort)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Pinned My Rank Bar */}
            <div className="px-4 py-2.5 border-t border-white/10 bg-black/55 flex items-center justify-between gap-2 text-xs shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-black text-cyan-300 tabular-nums">
                  {me ? `#${me.rank}` : '—'}
                </span>
                <span className="font-black text-white truncate">{snap.stats.playerName}</span>
              </div>
              <span className="font-black text-amber-300 tabular-nums whitespace-nowrap">
                {snap.stats.mmr} MMR · {snap.stats.wins} برد
              </span>
            </div>
          </>
        ) : (
          /* Iran VPS Configuration Panel */
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            <div className="p-3.5 rounded-2xl border border-cyan-400/25 bg-cyan-500/10 flex items-start gap-2.5">
              <Globe className="w-5 h-5 text-cyan-300 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs leading-relaxed">
                <p className="font-black text-white">آماده اتصال مستقیم به سرور VPS ایران</p>
                <p className="text-zinc-300">
                  این بازی بدون وابستگی به فایربیس یا سرویس‌های فیلترشده طراحی شده است. بعد از راه‌اندازی سرور با راهنمای
                  <span className="text-cyan-200 font-bold"> VPS_DEPLOY_GUIDE_FA.md </span>
                  آدرس آن را اینجا وارد کن تا لیدربورد و بازی آنلاین روی سرور اختصاصی خودت اجرا شود.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-black text-zinc-200">آدرس دامنه یا IP سرور VPS</label>
                <button
                  type="button"
                  onClick={() => setVpsInput('http://62.60.146.244:37152')}
                  className="text-[10px] font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer whitespace-nowrap"
                >
                  درج سریع سرور فعال ایران (پورت 37152)
                </button>
              </div>
              <input
                dir="ltr"
                type="text"
                value={vpsInput}
                onChange={(e) => setVpsInput(e.target.value)}
                placeholder="http://62.60.146.244:37152  یا  https://game.yourdomain.ir"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-black/65 border border-white/20 text-sm text-white font-mono placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400"
              />
              <p className="text-[10px] text-zinc-400">
                سرور ایران شما روی <span dir="ltr" className="text-emerald-300 font-mono">http://62.60.146.244:37152</span> فعال و تست شده است.
              </p>
            </div>

            {serverMsg && (
              <div
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                  health?.ok
                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                    : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{serverMsg}</span>
              </div>
            )}

            {health?.ok && (
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-sm font-black text-emerald-300 tabular-nums">{health.latencyMs}ms</div>
                  <div className="text-[10px] text-zinc-400">پینگ سرور</div>
                </div>
                <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-sm font-black text-amber-300 tabular-nums">{health.playersRanked}</div>
                  <div className="text-[10px] text-zinc-400">رکورددار</div>
                </div>
                <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-sm font-black text-cyan-300 tabular-nums">{health.activeRooms}</div>
                  <div className="text-[10px] text-zinc-400">اتاق فعال</div>
                </div>
                <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-sm font-black text-fuchsia-300 tabular-nums">{health.onlinePlayers ?? 0}</div>
                  <div className="text-[10px] text-zinc-400">آنلاین</div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                disabled={testing}
                onClick={() => void handleTestServer()}
                className="min-h-[46px] px-4 rounded-xl border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-xs font-black cursor-pointer"
              >
                {testing ? 'در حال تست…' : 'تست اتصال'}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveServer()}
                className="min-h-[46px] px-4 rounded-xl bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>ذخیره و اتصال</span>
              </button>
              <button
                type="button"
                onClick={() => void handleResetServer()}
                className="min-h-[46px] px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-zinc-300 text-xs font-bold cursor-pointer"
              >
                سرور پیش‌فرض
              </button>
            </div>

            <div className="p-3 rounded-2xl border border-white/10 bg-black/45 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-zinc-300 leading-relaxed min-w-0">
                <p className="font-bold text-white">نصب مستقیم بدون نیاز به GitHub (مناسب مخزن خصوصی)</p>
                <p className="text-[10px] text-zinc-400">
                  فایل را دانلود و روی سرور آپلود کن، سپس بزن: <code dir="ltr" className="text-emerald-300">sudo bash solar-striker-vps-setup.sh</code>
                </p>
              </div>
              <a
                href="/api/vps-bundle"
                download="solar-striker-vps-setup.sh"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/32 border border-emerald-400/45 text-emerald-200 text-[11px] font-black whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>دانلود اسکریپت کامل VPS</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
