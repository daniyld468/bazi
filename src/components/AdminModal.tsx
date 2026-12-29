import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Coins,
  KeyRound,
  LifeBuoy,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AccountUser,
  AdminOverviewStats,
  bootstrapAdminPassword,
  createAdminUser,
  deleteAdminUser,
  fetchAdminOverview,
  fetchAdminStatus,
  fetchAdminTickets,
  fetchAdminUsers,
  getAdminSessionToken,
  loginAdmin,
  logoutAdmin,
  RemoteAppStatus,
  replyAdminTicket,
  SupportTicket,
  updateAdminAppConfig,
  updateAdminUser,
} from '../game/netClient';

interface AdminModalProps {
  onClose: () => void;
}

type AdminTab = 'overview' | 'users' | 'tickets' | 'update';

export const AdminModal: React.FC<AdminModalProps> = ({ onClose }) => {
  const [authed, setAuthed] = useState(Boolean(getAdminSessionToken()));
  const [needsSetup, setNeedsSetup] = useState(false);
  const [pwInput, setPwInput] = useState('');
  const [tab, setTab] = useState<AdminTab>('overview');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [users, setUsers] = useState<AccountUser[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [ticketReply, setTicketReply] = useState('');

  // Create user form
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplay, setNewDisplay] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newCoins, setNewCoins] = useState('500');

  // Inline user action state
  const [coinTargetId, setCoinTargetId] = useState<number | null>(null);
  const [coinAmount, setCoinAmount] = useState('500');
  const [pwResetTargetId, setPwResetTargetId] = useState<number | null>(null);
  const [pwResetVal, setPwResetVal] = useState('');
  const [banTargetId, setBanTargetId] = useState<number | null>(null);
  const [banReason, setBanReason] = useState('');

  // Force Update config
  const [appCfg, setAppCfg] = useState<Partial<RemoteAppStatus>>({
    latestVersionCode: 1,
    latestVersionName: '1.0.0',
    minVersionCode: 1,
    forceUpdate: false,
    updateTitle: '',
    updateMessage: '',
    updateUrl: '',
    maintenanceMode: false,
    maintenanceMessage: '',
  });

  useEffect(() => {
    void (async () => {
      const s = await fetchAdminStatus();
      if (s.ok && !s.data.configured) {
        setNeedsSetup(true);
      }
    })();
  }, []);

  const loadOverview = useCallback(async () => {
    const res = await fetchAdminOverview();
    if (res.ok) {
      setStats(res.data.stats);
      setAppCfg(res.data.appConfig);
    } else if (res.status === 401) {
      setAuthed(false);
    }
  }, []);

  const loadUsers = useCallback(async (q = searchQ) => {
    const res = await fetchAdminUsers(q);
    if (res.ok) setUsers(res.data.users);
  }, [searchQ]);

  const loadTickets = useCallback(async () => {
    const res = await fetchAdminTickets('all');
    if (res.ok) setTickets(res.data.tickets);
  }, []);

  useEffect(() => {
    if (!authed) return;
    if (tab === 'overview' || tab === 'update') void loadOverview();
    if (tab === 'users') void loadUsers();
    if (tab === 'tickets') void loadTickets();
  }, [authed, tab, loadOverview, loadUsers, loadTickets]);

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = needsSetup
      ? await bootstrapAdminPassword(pwInput)
      : await loginAdmin(pwInput);
    setBusy(false);
    if (!res.ok) {
      if (res.data.needsSetup) setNeedsSetup(true);
      setMsg({ ok: false, text: res.data.error || 'رمز مدیریت اشتباه است.' });
      return;
    }
    setNeedsSetup(false);
    setPwInput('');
    setAuthed(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await createAdminUser({
      username: newUsername,
      displayName: newDisplay || newUsername,
      password: newPass,
      coins: Number(newCoins) || 320,
    });
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: res.data.error || 'ساخت حساب انجام نشد.' });
      return;
    }
    setNewUsername('');
    setNewDisplay('');
    setNewPass('');
    setShowCreateUser(false);
    setMsg({ ok: true, text: `حساب جدید با شناسه ${res.data.user.numericId} ساخته شد.` });
    void loadUsers();
  };

  const handleAddCoins = async (numericId: number, delta: number) => {
    setBusy(true);
    const res = await updateAdminUser(numericId, { coinsDelta: delta });
    setBusy(false);
    if (res.ok) {
      setCoinTargetId(null);
      setMsg({ ok: true, text: `موجودی کاربر #${numericId} به ${res.data.user.coins} سکه تغییر کرد.` });
      void loadUsers();
    } else {
      setMsg({ ok: false, text: res.data.error || 'خطا در تغییر سکه.' });
    }
  };

  const handleResetPw = async (numericId: number) => {
    if (pwResetVal.length < 4) {
      setMsg({ ok: false, text: 'رمز جدید باید حداقل ۴ کاراکتر باشد.' });
      return;
    }
    setBusy(true);
    const res = await updateAdminUser(numericId, { newPassword: pwResetVal });
    setBusy(false);
    if (res.ok) {
      setPwResetTargetId(null);
      setPwResetVal('');
      setMsg({ ok: true, text: `رمز کاربر #${numericId} با موفقیت تغییر کرد.` });
    } else {
      setMsg({ ok: false, text: res.data.error || 'خطا در تغییر رمز.' });
    }
  };

  const handleToggleBan = async (u: AccountUser, ban: boolean) => {
    setBusy(true);
    const res = await updateAdminUser(u.numericId, { banned: ban, banReason: ban ? banReason : '' });
    setBusy(false);
    if (res.ok) {
      setBanTargetId(null);
      setBanReason('');
      setMsg({ ok: true, text: ban ? `کاربر #${u.numericId} مسدود شد.` : `کاربر #${u.numericId} رفع مسدودیت شد.` });
      void loadUsers();
    }
  };

  const handleDeleteUser = async (numericId: number) => {
    setBusy(true);
    const res = await deleteAdminUser(numericId);
    setBusy(false);
    if (res.ok) {
      setMsg({ ok: true, text: `حساب #${numericId} حذف شد.` });
      void loadUsers();
    }
  };

  const handleTicketAction = async (ticketId: number, status: 'answered' | 'closed') => {
    setBusy(true);
    const res = await replyAdminTicket(ticketId, ticketReply.trim(), status);
    setBusy(false);
    if (res.ok) {
      setTicketReply('');
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? res.data.ticket : t)));
      setMsg({ ok: true, text: `تیکت #${ticketId} به‌روزرسانی شد.` });
    }
  };

  const handleSaveAppConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await updateAdminAppConfig(appCfg);
    setBusy(false);
    if (res.ok) {
      setAppCfg(res.data.appConfig);
      setMsg({ ok: true, text: 'تنظیمات آپدیت اجباری و تعمیرات روی سرور ذخیره شد.' });
    } else {
      setMsg({ ok: false, text: res.data.error || 'ذخیره تنظیمات ناموفق بود.' });
    }
  };

  const activeTicket = tickets.find((t) => t.id === selectedTicketId) ?? null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4"
      style={{ backgroundColor: 'rgba(4, 6, 12, 0.92)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-3xl border border-rose-400/45 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(11, 12, 20, 0.99)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-l from-rose-500 via-amber-400 to-teal-400 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-rose-400" />
            <div>
              <h2 className="text-sm sm:text-base font-black text-white">پنل مدیریت ویژه سازنده</h2>
              <p className="text-[10px] text-zinc-400">فقط در نسخه اختصاصی ادمین (مخفی در نسخه مایکت)</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {authed && (
              <button
                type="button"
                onClick={() => {
                  void logoutAdmin();
                  setAuthed(false);
                }}
                className="min-h-[34px] px-3 rounded-xl border border-rose-400/35 bg-rose-500/15 text-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>خروج</span>
              </button>
            )}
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

        {!authed ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <form onSubmit={(e) => void handleAdminAuth(e)} className="w-full max-w-sm space-y-3 text-center">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6 text-rose-300" />
              </div>
              <h3 className="text-base font-black text-white">
                {needsSetup ? 'تنظیم اولیه رمز پنل مدیریت' : 'ورود به پنل مدیریت'}
              </h3>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                {needsSetup
                  ? 'هنوز رمزی روی سرور تنظیم نشده است. رمز مدیریت را یک‌بار وارد کنید تا به‌صورت رمزنگاری‌شده روی سرور قفل شود.'
                  : 'رمز مدیریت سرور را وارد کنید.'}
              </p>
              {msg && (
                <div className="px-3 py-2 rounded-xl border border-rose-400/40 bg-rose-500/15 text-xs font-bold text-rose-200">
                  {msg.text}
                </div>
              )}
              <input
                dir="ltr"
                type="password"
                required
                minLength={needsSetup ? 6 : 1}
                value={pwInput}
                onChange={(e) => setPwInput(e.target.value)}
                placeholder="Admin Password"
                className="w-full min-h-[46px] px-4 rounded-xl bg-black/65 border border-white/20 text-sm text-white text-center focus:outline-none focus:border-rose-400"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[46px] rounded-xl bg-gradient-to-l from-rose-500 to-amber-500 text-zinc-950 text-sm font-black cursor-pointer"
              >
                {busy ? 'در حال بررسی…' : needsSetup ? 'ثبت رمز و ورود' : 'ورود به پنل'}
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="grid grid-cols-4 gap-1 p-1.5 mx-3 mt-2.5 rounded-2xl bg-black/55 border border-white/10 shrink-0">
              {([
                { id: 'overview', label: 'آمار کلی' },
                { id: 'users', label: 'کاربران' },
                { id: 'tickets', label: `تیکت‌ها${stats?.openTickets ? ` (${stats.openTickets})` : ''}` },
                { id: 'update', label: 'آپدیت اجباری' },
              ] as Array<{ id: AdminTab; label: string }>).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setMsg(null);
                  }}
                  className={`min-h-[36px] rounded-xl text-[11px] sm:text-xs font-black cursor-pointer whitespace-nowrap ${
                    tab === t.id ? 'bg-rose-500 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {msg && (
              <div
                className={`mx-3 mt-2 px-3 py-1.5 rounded-xl border text-xs font-bold shrink-0 ${
                  msg.ok
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                }`}
              >
                {msg.text}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
              {tab === 'overview' && stats && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {[
                    { label: 'کل کاربران', value: stats.totalUsers, color: 'text-teal-300' },
                    { label: 'کاربران بن‌شده', value: stats.bannedUsers, color: 'text-rose-300' },
                    { label: 'آنلاین الان', value: stats.onlinePlayers, color: 'text-emerald-300' },
                    { label: 'اتاق‌های فعال', value: stats.activeRooms, color: 'text-cyan-300' },
                    { label: 'تیکت‌های باز', value: stats.openTickets, color: 'text-amber-300' },
                    { label: 'بازیکنان رده‌بندی', value: stats.rankedPlayers, color: 'text-fuchsia-300' },
                  ].map((item) => (
                    <div key={item.label} className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 text-center">
                      <div className={`text-2xl font-black tabular-nums ${item.color}`}>{item.value}</div>
                      <div className="text-[11px] text-zinc-400 mt-1">{item.label}</div>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'users' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex-1 min-w-[180px] relative">
                      <Search className="w-3.5 h-3.5 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQ}
                        onChange={(e) => setSearchQ(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') void loadUsers(searchQ); }}
                        placeholder="جستجو با شناسه عددی، نام کاربری یا اسم..."
                        className="w-full min-h-[38px] pr-8 pl-3 rounded-xl bg-black/55 border border-white/15 text-xs text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadUsers(searchQ)}
                      className="min-h-[38px] px-3 rounded-xl bg-white/10 text-xs font-bold text-white cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCreateUser((v) => !v)}
                      className="min-h-[38px] px-3 rounded-xl bg-emerald-400 text-zinc-950 text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>ساخت حساب</span>
                    </button>
                  </div>

                  <p className="text-[10px] text-zinc-400">
                    برای امنیت بازیکنان، رمزها به‌صورت رمزنگاری‌شده ذخیره می‌شوند و قابل مشاهده نیستند؛ از دکمه کلید می‌توانید رمز هر حساب را ریست و تغییر دهید.
                  </p>

                  {showCreateUser && (
                    <form onSubmit={(e) => void handleCreateUser(e)} className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <input dir="ltr" required placeholder="username" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} className="min-h-[38px] px-2.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white" />
                      <input placeholder="نام نمایشی" value={newDisplay} onChange={(e) => setNewDisplay(e.target.value)} className="min-h-[38px] px-2.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white" />
                      <input dir="ltr" required minLength={4} placeholder="رمز" value={newPass} onChange={(e) => setNewPass(e.target.value)} className="min-h-[38px] px-2.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white" />
                      <input dir="ltr" type="number" placeholder="سکه" value={newCoins} onChange={(e) => setNewCoins(e.target.value)} className="min-h-[38px] px-2.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white" />
                      <button type="submit" className="min-h-[38px] rounded-lg bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer">ایجاد</button>
                    </form>
                  )}

                  <div className="space-y-2">
                    {users.length === 0 ? (
                      <div className="py-8 text-center text-xs text-zinc-400 flex flex-col items-center gap-2">
                        <Users className="w-6 h-6 opacity-50" />
                        <span>کاربری پیدا نشد.</span>
                      </div>
                    ) : (
                      users.map((u) => (
                        <div key={u.numericId} className={`p-3 rounded-2xl border space-y-2 ${u.banned ? 'border-rose-500/45 bg-rose-500/10' : 'border-white/10 bg-white/[0.03]'}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span dir="ltr" className="px-2 py-0.5 rounded-md bg-white/10 font-mono text-[11px] font-black text-amber-300">
                                #{u.numericId}
                              </span>
                              <span className="text-xs font-black text-white truncate">{u.displayName}</span>
                              <span dir="ltr" className="text-[11px] text-zinc-400">@{u.username}</span>
                              {u.banned && <span className="px-1.5 py-0.5 rounded bg-rose-500/30 text-[10px] font-black text-rose-200">مسدود</span>}
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-black text-amber-300 tabular-nums px-2">{u.coins} سکه</span>
                              <button type="button" onClick={() => setCoinTargetId(coinTargetId === u.numericId ? null : u.numericId)} className="px-2 py-1 rounded-lg bg-amber-400/20 text-amber-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer">
                                <Coins className="w-3 h-3" />سکه
                              </button>
                              <button type="button" onClick={() => setPwResetTargetId(pwResetTargetId === u.numericId ? null : u.numericId)} className="px-2 py-1 rounded-lg bg-cyan-500/20 text-cyan-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer">
                                <KeyRound className="w-3 h-3" />رمز
                              </button>
                              {u.banned ? (
                                <button type="button" onClick={() => void handleToggleBan(u, false)} className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 text-[10px] font-bold cursor-pointer">رفع بن</button>
                              ) : (
                                <button type="button" onClick={() => setBanTargetId(banTargetId === u.numericId ? null : u.numericId)} className="px-2 py-1 rounded-lg bg-rose-500/20 text-rose-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer">
                                  <Ban className="w-3 h-3" />بن
                                </button>
                              )}
                              <button type="button" onClick={() => void handleDeleteUser(u.numericId)} className="p-1 rounded-lg bg-white/5 text-zinc-400 hover:text-rose-300 cursor-pointer" aria-label="حذف">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {coinTargetId === u.numericId && (
                            <div className="flex items-center gap-2 pt-1">
                              <input dir="ltr" type="number" value={coinAmount} onChange={(e) => setCoinAmount(e.target.value)} className="w-28 min-h-[34px] px-2.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white" />
                              <button type="button" onClick={() => void handleAddCoins(u.numericId, Math.abs(Number(coinAmount) || 0))} className="px-3 min-h-[34px] rounded-lg bg-emerald-400 text-zinc-950 text-[11px] font-black cursor-pointer">+ دادن</button>
                              <button type="button" onClick={() => void handleAddCoins(u.numericId, -Math.abs(Number(coinAmount) || 0))} className="px-3 min-h-[34px] rounded-lg bg-rose-500 text-white text-[11px] font-black cursor-pointer">− کسر</button>
                            </div>
                          )}

                          {pwResetTargetId === u.numericId && (
                            <div className="flex items-center gap-2 pt-1">
                              <input dir="ltr" type="text" placeholder="رمز جدید (حداقل ۴)" value={pwResetVal} onChange={(e) => setPwResetVal(e.target.value)} className="flex-1 min-h-[34px] px-2.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white" />
                              <button type="button" onClick={() => void handleResetPw(u.numericId)} className="px-3 min-h-[34px] rounded-lg bg-cyan-400 text-zinc-950 text-[11px] font-black cursor-pointer">تغییر رمز</button>
                            </div>
                          )}

                          {banTargetId === u.numericId && (
                            <div className="flex items-center gap-2 pt-1">
                              <input type="text" placeholder="دلیل مسدودیت (اختیاری)" value={banReason} onChange={(e) => setBanReason(e.target.value)} className="flex-1 min-h-[34px] px-2.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white" />
                              <button type="button" onClick={() => void handleToggleBan(u, true)} className="px-3 min-h-[34px] rounded-lg bg-rose-500 text-white text-[11px] font-black cursor-pointer">تأیید بن</button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {tab === 'tickets' && (
                activeTicket ? (
                  <div className="space-y-2.5">
                    <button type="button" onClick={() => setSelectedTicketId(null)} className="text-xs font-bold text-teal-300 cursor-pointer">← بازگشت به فهرست تیکت‌ها</button>
                    <div className="text-xs font-black text-white">#{activeTicket.id} · {activeTicket.subject} (شناسه #{activeTicket.numericId} — {activeTicket.authorName})</div>
                    <div className="space-y-1.5 max-h-52 overflow-y-auto">
                      {activeTicket.messages.map((m, i) => (
                        <div key={i} className={`p-2.5 rounded-xl border text-xs ${m.sender === 'admin' ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100' : 'border-white/10 bg-white/[0.04] text-zinc-200'}`}>
                          <div className="text-[10px] font-black opacity-80">{m.name}</div>
                          <p>{m.text}</p>
                        </div>
                      ))}
                    </div>
                    <textarea rows={2} value={ticketReply} onChange={(e) => setTicketReply(e.target.value)} placeholder="پاسخ مدیریت..." className="w-full p-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white" />
                    <div className="flex gap-2">
                      <button type="button" disabled={busy} onClick={() => void handleTicketAction(activeTicket.id, 'answered')} className="flex-1 min-h-[38px] rounded-xl bg-emerald-400 text-zinc-950 text-xs font-black cursor-pointer">ارسال پاسخ</button>
                      <button type="button" disabled={busy} onClick={() => void handleTicketAction(activeTicket.id, 'closed')} className="px-4 min-h-[38px] rounded-xl border border-white/15 bg-white/10 text-zinc-200 text-xs font-bold cursor-pointer">بستن تیکت</button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {tickets.length === 0 ? (
                      <div className="py-8 text-center text-xs text-zinc-400 flex flex-col items-center gap-2">
                        <LifeBuoy className="w-6 h-6 opacity-50" />
                        <span>تیکتی وجود ندارد.</span>
                      </div>
                    ) : tickets.map((t) => (
                      <button key={t.id} type="button" onClick={() => setSelectedTicketId(t.id)} className="w-full p-3 rounded-xl border border-white/10 bg-white/[0.04] flex items-center justify-between gap-2 text-right cursor-pointer">
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">#{t.id} · {t.subject}</div>
                          <div className="text-[10px] text-zinc-400">{t.authorName} (شناسه #{t.numericId})</div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${t.status === 'open' ? 'bg-amber-400/20 text-amber-300' : t.status === 'answered' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-600/30 text-zinc-300'}`}>
                          {t.status === 'open' ? 'باز' : t.status === 'answered' ? 'پاسخ‌داده‌شده' : 'بسته'}
                        </span>
                      </button>
                    ))}
                  </div>
                )
              )}

              {tab === 'update' && (
                <form onSubmit={(e) => void handleSaveAppConfig(e)} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="flex items-center justify-between p-3 rounded-xl border border-amber-400/35 bg-amber-400/10 cursor-pointer">
                      <span className="text-xs font-black text-amber-200">فعال‌سازی آپدیت اجباری</span>
                      <input type="checkbox" checked={Boolean(appCfg.forceUpdate)} onChange={(e) => setAppCfg((c) => ({ ...c, forceUpdate: e.target.checked }))} className="w-5 h-5 accent-amber-400" />
                    </label>
                    <label className="flex items-center justify-between p-3 rounded-xl border border-rose-400/35 bg-rose-500/10 cursor-pointer">
                      <span className="text-xs font-black text-rose-200">حالت تعمیرات سرور</span>
                      <input type="checkbox" checked={Boolean(appCfg.maintenanceMode)} onChange={(e) => setAppCfg((c) => ({ ...c, maintenanceMode: e.target.checked }))} className="w-5 h-5 accent-rose-500" />
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <span className="text-[10px] text-zinc-400">حداقل نسخه (Code)</span>
                      <input dir="ltr" type="number" min={1} value={appCfg.minVersionCode ?? 1} onChange={(e) => setAppCfg((c) => ({ ...c, minVersionCode: Number(e.target.value) || 1 }))} className="w-full min-h-[38px] px-3 rounded-xl bg-black/60 border border-white/15 text-xs text-white" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-zinc-400">آخرین نسخه (Code)</span>
                      <input dir="ltr" type="number" min={1} value={appCfg.latestVersionCode ?? 1} onChange={(e) => setAppCfg((c) => ({ ...c, latestVersionCode: Number(e.target.value) || 1 }))} className="w-full min-h-[38px] px-3 rounded-xl bg-black/60 border border-white/15 text-xs text-white" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-zinc-400">نام نسخه</span>
                      <input dir="ltr" type="text" value={appCfg.latestVersionName ?? '1.0.0'} onChange={(e) => setAppCfg((c) => ({ ...c, latestVersionName: e.target.value }))} className="w-full min-h-[38px] px-3 rounded-xl bg-black/60 border border-white/15 text-xs text-white" />
                    </div>
                  </div>

                  <input type="text" value={appCfg.updateTitle ?? ''} onChange={(e) => setAppCfg((c) => ({ ...c, updateTitle: e.target.value }))} placeholder="عنوان پیام آپدیت" className="w-full min-h-[38px] px-3 rounded-xl bg-black/60 border border-white/15 text-xs text-white" />
                  <textarea rows={2} value={appCfg.updateMessage ?? ''} onChange={(e) => setAppCfg((c) => ({ ...c, updateMessage: e.target.value }))} placeholder="متن توضیحات آپدیت..." className="w-full p-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white" />
                  <input dir="ltr" type="url" value={appCfg.updateUrl ?? ''} onChange={(e) => setAppCfg((c) => ({ ...c, updateUrl: e.target.value }))} placeholder="https://myket.ir/app/ir.danial.atashmeydan" className="w-full min-h-[38px] px-3 rounded-xl bg-black/60 border border-white/15 text-xs text-white" />
                  <input type="text" value={appCfg.maintenanceMessage ?? ''} onChange={(e) => setAppCfg((c) => ({ ...c, maintenanceMessage: e.target.value }))} placeholder="پیام حالت تعمیرات" className="w-full min-h-[38px] px-3 rounded-xl bg-black/60 border border-white/15 text-xs text-white" />

                  <button type="submit" disabled={busy} className="w-full min-h-[44px] rounded-xl bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950 text-sm font-black inline-flex items-center justify-center gap-1.5 cursor-pointer">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ذخیره تنظیمات آپدیت</span>
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
