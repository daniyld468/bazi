import React, { useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  KeyRound,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import type { SolarStrikerEngine } from '../game/engine';
import {
  AccountUser,
  changeAccountPassword,
  loginAccount,
  logoutAccount,
  registerAccount,
  syncAccountProfile,
  updateAccountProfile,
} from '../game/netClient';
import { GameSnapshot, getLeagueInfo, getLevelInfo } from '../game/types';

interface ProfileModalProps {
  snap: GameSnapshot;
  account: AccountUser | null;
  engine: SolarStrikerEngine | null;
  onAccountChange: (user: AccountUser | null) => void;
  onOpenSupport: () => void;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  snap,
  account,
  engine,
  onAccountChange,
  onOpenSupport,
  onClose,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState(snap.stats.playerName || '');
  const [editName, setEditName] = useState(account?.displayName || snap.stats.playerName || '');
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [showPassForm, setShowPassForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const league = getLeagueInfo(snap.stats.mmr);
  const level = getLevelInfo(snap.stats.xp);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await loginAccount({ username: username.trim(), password });
    setBusy(false);
    if (!res.ok || !res.data.user) {
      setMsg({ type: 'err', text: res.data.error || 'ورود ناموفق بود.' });
      return;
    }
    engine?.applyAccountUser(res.data.user);
    onAccountChange(res.data.user);
    setEditName(res.data.user.displayName);
    setPassword('');
    setMsg({ type: 'ok', text: `خوش آمدی ${res.data.user.displayName}! شناسه شما: ${res.data.user.numericId}` });
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await registerAccount({
      username: username.trim(),
      password,
      displayName: displayName.trim() || username.trim(),
      initialStats: {
        xp: snap.stats.xp,
        mmr: snap.stats.mmr,
        bestSurvivalRally: snap.stats.bestSurvivalRally,
        fastestShotKmh: snap.stats.fastestShotKmh,
        equippedArena: snap.stats.equippedArena,
        equippedSkin: snap.stats.equippedSkin,
        equippedBall: snap.stats.equippedBall,
        equippedTrail: snap.stats.equippedTrail,
        equippedGoalFx: snap.stats.equippedGoalFx,
      },
    });
    setBusy(false);
    if (!res.ok || !res.data.user) {
      setMsg({ type: 'err', text: res.data.error || 'ثبت‌نام انجام نشد.' });
      return;
    }
    engine?.applyAccountUser(res.data.user);
    onAccountChange(res.data.user);
    setEditName(res.data.user.displayName);
    setPassword('');
    setMsg({
      type: 'ok',
      text: `حساب ساخته شد! شناسه عددی شما: ${res.data.user.numericId}`,
    });
  };

  const handleSaveName = async () => {
    const clean = editName.trim().slice(0, 18);
    if (!clean) return;
    engine?.setPlayerName(clean);
    if (!account) {
      setMsg({ type: 'ok', text: 'نام محلی ذخیره شد. برای ذخیره دائمی روی سرور، ثبت‌نام کنید.' });
      return;
    }
    setBusy(true);
    const res = await updateAccountProfile({ displayName: clean });
    setBusy(false);
    if (!res.ok || !res.data.user) {
      setMsg({ type: 'err', text: res.data.error || 'به‌روزرسانی نام انجام نشد.' });
      return;
    }
    onAccountChange(res.data.user);
    setMsg({ type: 'ok', text: 'نام پروفایل روی سرور ذخیره شد.' });
  };

  const handleSync = async () => {
    if (!account) return;
    setBusy(true);
    const res = await syncAccountProfile({
      displayName: snap.stats.playerName,
      mmr: snap.stats.mmr,
      xp: snap.stats.xp,
      wins: snap.stats.wins,
      losses: snap.stats.losses,
      bestStreak: snap.stats.bestStreak,
      bestSurvivalRally: snap.stats.bestSurvivalRally,
      fastestShotKmh: snap.stats.fastestShotKmh,
      totalGoals: snap.stats.totalGoals,
      cupsWon: snap.stats.cupsWon,
      equippedArena: snap.stats.equippedArena,
      equippedSkin: snap.stats.equippedSkin,
      equippedBall: snap.stats.equippedBall,
      equippedTrail: snap.stats.equippedTrail,
      equippedGoalFx: snap.stats.equippedGoalFx,
      unlockedArenas: snap.stats.unlockedArenas,
      unlockedSkins: snap.stats.unlockedSkins,
      unlockedBalls: snap.stats.unlockedBalls,
      unlockedTrails: snap.stats.unlockedTrails,
      unlockedGoalFx: snap.stats.unlockedGoalFx,
      upgrades: snap.stats.upgrades,
    });
    setBusy(false);
    if (!res || !res.ok || !res.data.user) {
      setMsg({ type: 'err', text: res?.data.error || 'همگام‌سازی انجام نشد.' });
      return;
    }
    engine?.applyAccountUser(res.data.user);
    onAccountChange(res.data.user);
    setMsg({ type: 'ok', text: 'اطلاعات حساب با سرور ایران همگام شد.' });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await changeAccountPassword(curPass, newPass);
    setBusy(false);
    if (!res.ok) {
      setMsg({ type: 'err', text: res.data.error || 'تغییر رمز انجام نشد.' });
      return;
    }
    setCurPass('');
    setNewPass('');
    setShowPassForm(false);
    setMsg({ type: 'ok', text: 'رمز عبور با موفقیت تغییر کرد.' });
  };

  const handleLogout = async () => {
    await logoutAccount();
    onAccountChange(null);
    setMsg({ type: 'ok', text: 'از حساب کاربری خارج شدید.' });
  };

  const handleCopyId = async () => {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(String(account.numericId));
    } catch {
      // Clipboard blocked in some WebViews
    }
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4"
      style={{ backgroundColor: 'rgba(6, 8, 16, 0.86)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-3xl border border-teal-400/40 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(10, 14, 24, 0.98)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-l from-teal-400 via-amber-400 to-cyan-500 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-teal-300" />
            <div>
              <h2 className="text-sm sm:text-base font-black text-white">پروفایل و حساب کاربری</h2>
              <p className="text-[10px] text-zinc-400">ذخیره امن روی سرور اختصاصی ایران</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenSupport}
              className="min-h-[34px] px-3 rounded-xl border border-amber-400/40 bg-amber-400/15 text-amber-200 text-xs font-bold cursor-pointer"
            >
              پشتیبانی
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

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5">
          {msg && (
            <div
              className={`px-3 py-2 rounded-xl border text-xs font-bold ${
                msg.type === 'ok'
                  ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-400/45 bg-rose-500/15 text-rose-200'
              }`}
            >
              {msg.text}
            </div>
          )}

          {account ? (
            <div className="space-y-3">
              {/* Identity Banner */}
              <div className="p-3.5 rounded-2xl border border-teal-400/35 bg-teal-500/10 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-black text-white">{account.displayName}</span>
                    <span
                      className="px-2 py-0.5 rounded-lg text-[10px] font-black border"
                      style={{ color: league.tier.color, borderColor: league.tier.border }}
                    >
                      لیگ {league.tier.name} · سطح {level.level}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-zinc-300">
                    <span>شناسه عددی:</span>
                    <span dir="ltr" className="font-mono font-black text-amber-300">{account.numericId}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyId()}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-bold text-white cursor-pointer"
                    >
                      {copiedId ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedId ? 'کپی شد' : 'کپی'}</span>
                    </button>
                  </div>
                  <div className="text-[11px] text-zinc-400" dir="ltr">@{account.username}</div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="px-3 py-1.5 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center gap-1.5 text-amber-300 font-black text-sm tabular-nums">
                    <Coins className="w-4 h-4" />
                    <span>{account.coins}</span>
                  </div>
                </div>
              </div>

              {/* Edit Display Name */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={18}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="نام نمایشی جدید..."
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-black/55 border border-white/15 text-sm font-bold text-white focus:outline-none focus:border-teal-400"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveName()}
                  className="min-h-[42px] px-4 rounded-xl bg-teal-400 hover:bg-teal-300 text-zinc-950 text-xs font-black cursor-pointer whitespace-nowrap"
                >
                  ذخیره نام
                </button>
              </div>

              {/* Action Strip */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSync()}
                  className="min-h-[40px] px-3 rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-200 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  <span>همگام‌سازی</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPassForm((v) => !v)}
                  className="min-h-[40px] px-3 rounded-xl border border-white/15 bg-white/5 text-zinc-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>تغییر رمز</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="min-h-[40px] px-3 rounded-xl border border-rose-400/40 bg-rose-500/15 text-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>خروج</span>
                </button>
              </div>

              {showPassForm && (
                <form onSubmit={(e) => void handleChangePassword(e)} className="p-3 rounded-2xl bg-black/45 border border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="password"
                    required
                    value={curPass}
                    onChange={(e) => setCurPass(e.target.value)}
                    placeholder="رمز فعلی"
                    className="min-h-[40px] px-3 rounded-xl bg-black/60 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder="رمز جدید"
                    className="min-h-[40px] px-3 rounded-xl bg-black/60 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] px-3 rounded-xl bg-amber-400 text-zinc-950 text-xs font-black cursor-pointer"
                  >
                    ثبت رمز جدید
                  </button>
                </form>
              )}

              {/* Compact Stats */}
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: 'بردها', val: snap.stats.wins, col: 'text-emerald-300' },
                  { label: 'جام‌ها', val: snap.stats.cupsWon, col: 'text-amber-300' },
                  { label: 'امتیاز لیگ', val: snap.stats.mmr, col: 'text-teal-300' },
                  { label: 'تندترین شوت', val: `${snap.stats.fastestShotKmh}`, col: 'text-orange-300' },
                ].map((s) => (
                  <div key={s.label} className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                    <div className={`text-base font-black tabular-nums ${s.col}`}>{s.val}</div>
                    <div className="text-[10px] text-zinc-400">{s.label}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Guest Name Quick Edit */}
              <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>در حال بازی به‌صورت مهمان هستید — با ثبت‌نام، شناسه عددی می‌گیرید و سکه‌ها و امتیازتان ذخیره می‌شود.</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={18}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="نام بازیکن مهمان..."
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-black/55 border border-white/15 text-xs font-bold text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveName()}
                    className="min-h-[38px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
                  >
                    ذخیره نام
                  </button>
                </div>
              </div>

              {/* Auth Tabs */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/55 border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setMsg(null);
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    authTab === 'login' ? 'bg-teal-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>ورود به حساب</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setMsg(null);
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    authTab === 'register' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>ثبت‌نام جدید</span>
                </button>
              </div>

              {authTab === 'login' ? (
                <form onSubmit={(e) => void handleLogin(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    dir="ltr"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="نام کاربری یا شناسه عددی (مثلاً 10001)"
                    className="min-h-[44px] px-3.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-teal-400"
                  />
                  <input
                    dir="ltr"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="رمز عبور"
                    className="min-h-[44px] px-3.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-teal-400"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="sm:col-span-2 min-h-[46px] rounded-xl bg-gradient-to-l from-teal-400 to-cyan-500 text-zinc-950 text-sm font-black cursor-pointer"
                  >
                    {busy ? 'در حال ورود…' : 'ورود به حساب'}
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleRegister(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    maxLength={18}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="نام نمایشی (فارسی)"
                    className="min-h-[44px] px-3.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                  <input
                    dir="ltr"
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="username (انگلیسی)"
                    className="min-h-[44px] px-3.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                  <input
                    dir="ltr"
                    type="password"
                    required
                    minLength={4}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="رمز عبور (حداقل ۴)"
                    className="min-h-[44px] px-3.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="sm:col-span-3 min-h-[46px] rounded-xl bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950 text-sm font-black cursor-pointer"
                  >
                    {busy ? 'در حال ساخت حساب…' : 'ساخت حساب و دریافت شناسه عددی'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
