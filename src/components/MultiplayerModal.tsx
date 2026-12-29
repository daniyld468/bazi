import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Server,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ArenaNetClient,
  fetchNetworkInfo,
  fetchOpenRooms,
  getSavedServerUrl,
  NetLobbyState,
  NetRole,
  NetworkInfo,
  OpenRoomInfo,
} from '../game/netClient';
import {
  ArenaId,
  GameSnapshot,
  IS_ADMIN_BUILD,
  SHOP_ARENAS,
  SHOP_BALLS,
  SHOP_GOAL_FX,
  SHOP_SKINS,
  SHOP_TRAILS,
  StrikerSkinId,
} from '../game/types';
import { HERO_ART } from '../game/shopArt';
import { BallArt } from './ShopVisuals';

interface MultiplayerModalProps {
  snap: GameSnapshot;
  netClient: ArenaNetClient;
  lobby: NetLobbyState | null;
  myRole: NetRole | null;
  pingMs: number;
  statusMsg: string | null;
  liveRooms?: OpenRoomInfo[];
  liveOnlineCount?: number;
  onNameChange: (name: string) => void;
  onStatus: (msg: string | null) => void;
  onOpenVpsSettings?: () => void;
  onClose: () => void;
  onLeaveLobby: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  snap,
  netClient,
  lobby,
  myRole,
  pingMs,
  statusMsg,
  liveRooms,
  liveOnlineCount = 0,
  onNameChange,
  onStatus,
  onOpenVpsSettings,
  onClose,
  onLeaveLobby,
}) => {
  const [connTab, setConnTab] = useState<'online' | 'hotspot'>('online');
  const savedVps = getSavedServerUrl();
  const [customIp, setCustomIp] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [selectedArena, setSelectedArena] = useState<ArenaId>(snap.stats.equippedArena);
  const [targetScore, setTargetScore] = useState(5);
  const [isPublicRoom, setIsPublicRoom] = useState(true);
  const [roomNameDraft, setRoomNameDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [serverReachable, setServerReachable] = useState<boolean | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState(liveOnlineCount);
  const [netInfo, setNetInfo] = useState<NetworkInfo | null>(null);
  const [openRooms, setOpenRooms] = useState<OpenRoomInfo[]>(liveRooms ?? []);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState(snap.stats.playerName);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (Array.isArray(liveRooms) && connTab === 'online' && netClient.isConnected()) {
      setOpenRooms(liveRooms);
      setServerReachable(true);
    }
  }, [liveRooms, connTab, netClient]);

  useEffect(() => {
    if (liveOnlineCount > 0 && connTab === 'online') {
      setOnlinePlayers(liveOnlineCount);
    }
  }, [liveOnlineCount, connTab]);

  const loadDiscovery = useCallback(
    async (addr?: string, silent = false) => {
      if (!silent) setLoadingRooms(true);
      const targetAddr = addr !== undefined ? addr : connTab === 'hotspot' ? customIp.trim() : '';
      const [info, roomRes] = await Promise.all([
        fetchNetworkInfo(targetAddr),
        fetchOpenRooms(targetAddr),
      ]);
      if (info) setNetInfo(info);
      setOpenRooms(roomRes.open);
      setOnlinePlayers(roomRes.onlinePlayers);
      setServerReachable(roomRes.reachable);
      if (!silent) setLoadingRooms(false);
    },
    [connTab, customIp],
  );

  useEffect(() => {
    if (lobby) return;
    void loadDiscovery(connTab === 'hotspot' ? customIp.trim() : '', false);
    const timer = window.setInterval(() => {
      if (connTab === 'online') {
        void loadDiscovery('', true);
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [connTab, lobby, loadDiscovery, customIp]);

  const copyText = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
    } catch {
      // Clipboard may be restricted
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const makeProfile = () => {
    const finalName = nameDraft.trim() || 'قهرمان آرنا';
    onNameChange(finalName);
    return {
      name: finalName,
      skin: snap.stats.equippedSkin,
      ball: snap.stats.equippedBall,
      trail: snap.stats.equippedTrail,
      goalFx: snap.stats.equippedGoalFx,
    };
  };

  const handleCreate = async () => {
    if (connTab === 'online' && isPublicRoom && isOffline) {
      onStatus('برای ساخت اتاق عمومی نیاز به اینترنت و اتصال به سرور است.');
      return;
    }
    setBusy(true);
    onStatus(null);
    try {
      const addr = connTab === 'hotspot' ? customIp.trim() : '';
      await netClient.connect(addr);
      netClient.createRoom(selectedArena, targetScore, makeProfile(), {
        isPublic: isPublicRoom,
        roomName: roomNameDraft.trim() || undefined,
      });
    } catch (e) {
      setServerReachable(false);
      onStatus(
        e instanceof Error
          ? e.message
          : 'اتصال به سرور برقرار نشد. اینترنت یا آدرس VPS را بررسی کن.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (codeOverride?: string) => {
    const code = (codeOverride ?? roomCodeInput).toUpperCase().trim();
    if (code.length < 3) {
      onStatus('لطفاً کد ۴ حرفی اتاق را وارد کن.');
      return;
    }
    if (connTab === 'online' && isOffline) {
      onStatus('اینترنت قطع است! برای ورود به اتاق آنلاین به اینترنت وصل شو.');
      return;
    }
    setBusy(true);
    onStatus(null);
    try {
      const addr = connTab === 'hotspot' ? customIp.trim() : '';
      await netClient.connect(addr);
      netClient.joinRoom(code, makeProfile());
    } catch (e) {
      setServerReachable(false);
      onStatus(e instanceof Error ? e.message : 'اتصال به سرور برقرار نشد.');
    } finally {
      setBusy(false);
    }
  };

  const lobbyIsPublic = lobby?.isPublic !== false;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/80"
      onClick={lobby ? undefined : onClose}
    >
      <div
        className="relative w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-3xl border border-cyan-400/35 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(10, 14, 24, 0.98)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-l from-cyan-400 via-emerald-400 to-amber-400" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-400/18 border border-emerald-400/45 flex items-center justify-center text-emerald-300 shrink-0">
              <Wifi className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-white truncate">
                بازی آنلاین و اتاق‌های عمومی / خصوصی
              </h2>
              <p className="text-[10px] sm:text-[11px] text-zinc-400 truncate">
                اتاق عمومی را همه بازیکنان آنلاین می‌بینند؛ اتاق خصوصی فقط با کد ۴ حرفی باز می‌شود.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (lobby) onLeaveLobby();
              onClose();
            }}
            aria-label="بستن"
            className="w-8 h-8 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3">
          {statusMsg && (
            <div className="px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/45 text-xs font-bold text-rose-200 text-center">
              {statusMsg}
            </div>
          )}

          {/* Active Room Lobby View */}
          {lobby ? (
            <div className="space-y-3.5">
              <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-500/15 to-amber-500/10 border border-cyan-400/40 text-center">
                <div className="flex flex-wrap items-center justify-center gap-2 mb-1.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                      lobbyIsPublic
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    }`}
                  >
                    {lobbyIsPublic ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    <span>
                      {lobbyIsPublic
                        ? 'اتاق عمومی · قابل مشاهده برای همه'
                        : 'اتاق خصوصی · فقط با کد'}
                    </span>
                  </span>
                  {lobby.roomName && (
                    <span className="text-xs font-bold text-white">{lobby.roomName}</span>
                  )}
                </div>

                <div className="text-[11px] text-cyan-200 font-bold">
                  {lobbyIsPublic ? 'کد مستقیم اتاق (اختیاری)' : 'کد اتاق خصوصی (به دوستت بفرست!)'}
                </div>
                <div className="mt-1 flex items-center justify-center gap-3">
                  <span
                    dir="ltr"
                    className="text-3xl sm:text-4xl font-black tracking-[0.22em] text-white tabular-nums"
                  >
                    {lobby.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(lobby.code, 'code')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-white cursor-pointer"
                  >
                    {copiedKey === 'code' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>کپی شد</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>کپی</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="mt-2 flex items-center justify-center gap-3 text-[11px] text-zinc-300">
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-bold tabular-nums">
                    <Wifi className="w-3 h-3" />
                    {pingMs > 0 ? `${pingMs} ms` : 'متصل'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {SHOP_ARENAS.find((a) => a.id === lobby.arenaId)?.name ?? lobby.arenaId}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{lobby.targetScore} گل</span>
                </div>
              </div>

              {/* Players with Real Equipped Robot Portraits */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  {
                    label: 'میزبان (بازیکن ۱)',
                    data: lobby.players.p1,
                    accent: 'border-cyan-400/50 text-cyan-300',
                    ring: 'border-cyan-400/70',
                  },
                  {
                    label: 'مهمان (بازیکن ۲)',
                    data: lobby.players.p2,
                    accent: 'border-amber-400/50 text-amber-300',
                    ring: 'border-amber-400/70',
                  },
                ].map((slot) => {
                  const skinId = (slot.data?.skin && slot.data.skin in HERO_ART ? slot.data.skin : 'striker') as StrikerSkinId;
                  const skinMeta = SHOP_SKINS.find((s) => s.id === skinId) ?? SHOP_SKINS[0];
                  return (
                    <div
                      key={slot.label}
                      className={`p-3 rounded-2xl border bg-white/5 flex items-center gap-2.5 ${
                        slot.data ? slot.accent : 'border-dashed border-white/15 text-zinc-500 justify-center'
                      }`}
                    >
                      {slot.data ? (
                        <>
                          <div className={`w-14 h-14 rounded-xl overflow-hidden border-2 ${slot.ring} bg-black/60 shrink-0`}>
                            <img
                              src={HERO_ART[skinId]}
                              alt={skinMeta.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-top"
                            />
                          </div>
                          <div className="min-w-0 text-right">
                            <div className="text-[10px] font-bold">{slot.label}</div>
                            <div className="text-sm font-black text-white truncate mt-0.5">
                              {slot.data.name}
                            </div>
                            <div className="text-[10px] text-zinc-300 truncate">{skinMeta.name}</div>
                          </div>
                        </>
                      ) : (
                        <div className="py-2 flex items-center justify-center gap-1.5 text-xs text-zinc-400">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>
                            {lobbyIsPublic ? 'در انتظار بازیکن آنلاین…' : 'منتظر ورود با کد…'}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Shared Winning Ball & Glow Light Banner */}
              {lobby.matchCosmetics && (() => {
                const winBall = SHOP_BALLS.find((b) => b.id === lobby.matchCosmetics?.ball) ?? SHOP_BALLS[0];
                const winTrail = SHOP_TRAILS.find((t) => t.id === lobby.matchCosmetics?.trail) ?? SHOP_TRAILS[0];
                const winFx = SHOP_GOAL_FX.find((g) => g.id === lobby.matchCosmetics?.goalFx) ?? SHOP_GOAL_FX[0];
                return (
                  <div className="p-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/10 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-black/65 border border-white/15 flex items-center justify-center shrink-0">
                      <BallArt ballId={winBall.id} size={46} />
                    </div>
                    <div className="flex-1 min-w-0 text-right">
                      <div className="text-[10px] font-black text-amber-300">
                        توپ و نور مشترک مسابقه (گران‌تر انتخاب شد!)
                      </div>
                      <div className="text-xs font-black text-white truncate mt-0.5">
                        {winBall.name}{' '}
                        <span className="text-[10px] font-bold text-cyan-200">
                          · انتخاب {lobby.matchCosmetics.ballOwnerName}
                        </span>
                      </div>
                      <div className="text-[10px] text-zinc-300 truncate mt-0.5">
                        دنباله: {winTrail.name} · افکت گل: {winFx.name}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Host LAN IPs reminder when on Hotspot */}
              {connTab === 'hotspot' && netInfo && netInfo.ips.length > 0 && (
                <div className="p-2.5 rounded-xl bg-black/50 border border-white/10 text-[11px] text-zinc-300 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-emerald-300">IP لوکال میزبان:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {netInfo.ips.map((ip) => (
                      <button
                        key={ip}
                        type="button"
                        dir="ltr"
                        onClick={() => copyText(`${ip}:${netInfo.port}`, ip)}
                        className="px-2 py-0.5 rounded bg-white/10 font-mono text-amber-300 cursor-pointer"
                      >
                        {ip}:{netInfo.port} {copiedKey === ip ? '✓' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center gap-2">
                {myRole === 'p1' ? (
                  <button
                    type="button"
                    disabled={!lobby.players.p2}
                    onClick={() => netClient.startMatch()}
                    className={`flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-2xl text-sm font-black cursor-pointer ${
                      lobby.players.p2
                        ? 'bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950 shadow-xl shadow-amber-500/20'
                        : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    <Play className="w-4 h-4 fill-zinc-950" />
                    <span>{lobby.players.p2 ? 'شروع نبرد دونفره!' : 'منتظر پیوستن حریف…'}</span>
                  </button>
                ) : (
                  <div className="flex-1 py-3 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 text-xs font-bold text-cyan-200 text-center">
                    منتظر شروع بازی توسط میزبان هستی…
                  </div>
                )}

                <button
                  type="button"
                  onClick={onLeaveLobby}
                  className="px-4 py-3 rounded-2xl border border-white/15 text-xs font-bold text-zinc-300 hover:text-white cursor-pointer shrink-0"
                >
                  خروج
                </button>
              </div>
            </div>
          ) : (
            /* Setup / Create / Live Public Browser View */
            <>
              {/* Top Row: Player Name + Connection Mode Switcher */}
              <div className="grid grid-cols-1 sm:grid-cols-[1.1fr_1fr] gap-2.5 items-end">
                <label className="block">
                  <span className="text-[11px] font-bold text-zinc-300">اسم نمایشی تو:</span>
                  <input
                    type="text"
                    maxLength={16}
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="مثلاً دانیال"
                    className="mt-1 w-full min-h-[40px] px-3 rounded-xl bg-black/60 border border-white/15 focus:border-cyan-400 outline-none text-sm font-bold text-white"
                  />
                </label>

                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/55 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setConnTab('online')}
                    className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-lg text-[11px] font-black cursor-pointer whitespace-nowrap ${
                      connTab === 'online'
                        ? 'bg-cyan-400 text-zinc-950'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>آنلاین (اینترنتی)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConnTab('hotspot')}
                    className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-lg text-[11px] font-black cursor-pointer whitespace-nowrap ${
                      connTab === 'hotspot'
                        ? 'bg-emerald-400 text-zinc-950'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Server className="w-3.5 h-3.5" />
                    <span>هات‌اسپات / LAN</span>
                  </button>
                </div>
              </div>

              {/* Active Server Status Strip (Online Tab) */}
              {connTab === 'online' ? (
                <div
                  className={`px-3 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                    isOffline || serverReachable === false
                      ? 'bg-rose-500/12 border-rose-400/40'
                      : 'bg-cyan-500/10 border-cyan-400/25'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isOffline || serverReachable === false ? (
                      <WifiOff className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    )}
                    <span className="text-zinc-300 truncate">
                      {isOffline ? (
                        <strong className="text-rose-300">اینترنت قطع است — اتاق عمومی نیاز به اینترنت دارد</strong>
                      ) : serverReachable === false ? (
                        <strong className="text-rose-300">سرور آنلاین در دسترس نیست</strong>
                      ) : IS_ADMIN_BUILD ? (
                        <>
                          متصل به{' '}
                          <span dir="ltr" className="font-mono text-cyan-200 font-bold">
                            {savedVps || 'سرور ایران'}
                          </span>
                        </>
                      ) : (
                        <strong className="text-emerald-200">متصل به سرور آنلاین ایران</strong>
                      )}
                    </span>
                    {!isOffline && serverReachable !== false && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black tabular-nums whitespace-nowrap shrink-0">
                        {onlinePlayers} آنلاین
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void loadDiscovery('', false)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-zinc-200 font-bold cursor-pointer"
                      title="بروزرسانی لیست"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingRooms ? 'animate-spin' : ''}`} />
                    </button>
                    {IS_ADMIN_BUILD && onOpenVpsSettings && (
                      <button
                        type="button"
                        onClick={onOpenVpsSettings}
                        className="px-2.5 py-1 rounded-lg bg-white/12 hover:bg-white/22 text-cyan-200 font-black cursor-pointer whitespace-nowrap"
                      >
                        تنظیم سرور
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                /* Hotspot / LAN IP panel */
                <div className="p-3 rounded-2xl bg-emerald-500/8 border border-emerald-400/35 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-emerald-300">
                      آدرس IP میزبان روی هات‌اسپات / Wi-Fi:
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadDiscovery(customIp, false)}
                      className="inline-flex items-center gap-1 text-[10px] text-zinc-300 hover:text-white cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingRooms ? 'animate-spin' : ''}`} />
                      <span>بررسی</span>
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      dir="ltr"
                      type="text"
                      value={customIp}
                      onChange={(e) => setCustomIp(e.target.value)}
                      placeholder="192.168.43.1:3000"
                      className="flex-1 px-3 py-1.5 rounded-xl bg-black/65 border border-white/15 focus:border-emerald-400 outline-none text-xs font-mono text-amber-300 text-left"
                    />
                    {netInfo && netInfo.ips.length > 0 && (
                      <button
                        type="button"
                        dir="ltr"
                        onClick={() => {
                          const v = `${netInfo.ips[0]}:${netInfo.port}`;
                          setCustomIp(v);
                          void copyText(v, netInfo.ips[0]);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 font-mono text-[11px] text-emerald-200 cursor-pointer shrink-0"
                      >
                        {netInfo.ips[0]}:{netInfo.port} {copiedKey === netInfo.ips[0] ? '✓' : ''}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Landscape 2-Column: Create Room (Public/Private) | Live Public Browser + Code Join */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Column 1: Create Room Card */}
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/12 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" />
                      <span>ساخت اتاق جدید</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {[3, 5, 7].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setTargetScore(n)}
                          className={`w-7 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                            targetScore === n
                              ? 'bg-amber-400 text-zinc-950'
                              : 'bg-black/40 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Public vs Private Toggle */}
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/55 border border-white/10">
                    <button
                      type="button"
                      onClick={() => setIsPublicRoom(true)}
                      className={`min-h-[34px] inline-flex items-center justify-center gap-1 rounded-lg text-[11px] font-black cursor-pointer transition-colors ${
                        isPublicRoom
                          ? 'bg-emerald-400 text-zinc-950'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>عمومی (همه ببینند)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPublicRoom(false)}
                      className={`min-h-[34px] inline-flex items-center justify-center gap-1 rounded-lg text-[11px] font-black cursor-pointer transition-colors ${
                        !isPublicRoom
                          ? 'bg-amber-400 text-zinc-950'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>خصوصی (با کد)</span>
                    </button>
                  </div>

                  {isPublicRoom && (
                    <input
                      type="text"
                      maxLength={22}
                      value={roomNameDraft}
                      onChange={(e) => setRoomNameDraft(e.target.value)}
                      placeholder={`نام اتاق (مثلاً: نبرد ${nameDraft || 'دانیال'})`}
                      className="w-full min-h-[36px] px-3 rounded-xl bg-black/55 border border-emerald-400/25 focus:border-emerald-400 outline-none text-xs font-bold text-white"
                    />
                  )}

                  <div className="grid grid-cols-4 gap-1">
                    {SHOP_ARENAS.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setSelectedArena(a.id)}
                        className={`py-1.5 px-1 rounded-lg text-[10px] font-bold border truncate cursor-pointer ${
                          selectedArena === a.id
                            ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                            : 'border-white/10 bg-black/40 text-zinc-400'
                        }`}
                      >
                        {a.name.split(' ')[0]}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={busy || (connTab === 'online' && isPublicRoom && isOffline)}
                    onClick={() => void handleCreate()}
                    className={`mt-auto w-full min-h-[42px] rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 transition-transform active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      isPublicRoom
                        ? 'bg-gradient-to-l from-emerald-300 to-cyan-400 text-zinc-950'
                        : 'bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950'
                    }`}
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isPublicRoom ? (
                      <Globe className="w-4 h-4" />
                    ) : (
                      <Lock className="w-4 h-4" />
                    )}
                    <span>
                      {isPublicRoom ? 'ساخت اتاق عمومی آنلاین' : 'ساخت اتاق خصوصی و کد'}
                    </span>
                  </button>
                </div>

                {/* Column 2: Live Public Rooms Browser + Private Code Join */}
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/12 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-cyan-300 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5" />
                      <span>اتاق‌های عمومی باز</span>
                    </span>
                    <span className="text-[10px] font-bold text-zinc-400 tabular-nums">
                      {openRooms.length} اتاق
                    </span>
                  </div>

                  <div className="flex-1 min-h-[104px] max-h-[132px] overflow-y-auto space-y-1.5 pr-0.5">
                    {isOffline && connTab === 'online' ? (
                      <div className="h-full flex flex-col items-center justify-center text-center p-3 rounded-xl bg-black/40 border border-rose-400/25 gap-1.5">
                        <WifiOff className="w-5 h-5 text-rose-400" />
                        <p className="text-[11px] font-bold text-rose-200">
                          برای دیدن اتاق‌های عمومی به اینترنت نیاز است
                        </p>
                      </div>
                    ) : serverReachable === false && connTab === 'online' ? (
                      <div className="h-full flex flex-col items-center justify-center text-center p-3 rounded-xl bg-black/40 border border-amber-400/25 gap-1.5">
                        <Server className="w-5 h-5 text-amber-400" />
                        <p className="text-[11px] text-amber-200 font-bold">
                          ارتباط با سرور ایران برقرار نشد
                        </p>
                        {IS_ADMIN_BUILD && onOpenVpsSettings && (
                          <button
                            type="button"
                            onClick={onOpenVpsSettings}
                            className="px-2.5 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[10px] font-black cursor-pointer"
                          >
                            تنظیم سرور
                          </button>
                        )}
                      </div>
                    ) : openRooms.length > 0 ? (
                      openRooms.map((r) => {
                        const arenaLabel =
                          SHOP_ARENAS.find((a) => a.id === r.arenaId)?.name.split(' ')[0] ??
                          r.arenaId;
                        return (
                          <div
                            key={r.code}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-black/55 border border-white/10 hover:border-emerald-400/45 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-black text-white truncate">
                                {r.roomName || `اتاق ${r.hostName}`}
                              </div>
                              <div className="text-[9px] text-zinc-400 flex items-center gap-1.5">
                                <span className="truncate">{r.hostName}</span>
                                <span aria-hidden="true">·</span>
                                <span>{arenaLabel}</span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{r.targetScore} گل</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleJoin(r.code)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-[10px] font-black cursor-pointer shrink-0"
                            >
                              ورود
                            </button>
                          </div>
                        );
                      })
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-center p-3 rounded-xl bg-black/35 border border-dashed border-white/12">
                        <p className="text-[11px] font-bold text-zinc-400">
                          الان اتاق عمومی بازی باز نیست
                        </p>
                        <p className="text-[10px] text-zinc-500 mt-0.5">
                          اولین اتاق عمومی را بساز تا بقیه ببینند و بیایند!
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Private Code Join Row */}
                  <div className="pt-2 border-t border-white/10 flex items-center gap-1.5">
                    <div className="flex items-center gap-1 text-[10px] font-bold text-amber-300 shrink-0">
                      <Lock className="w-3 h-3" />
                      <span>کد خصوصی:</span>
                    </div>
                    <input
                      dir="ltr"
                      type="text"
                      maxLength={6}
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                      placeholder="K7M4"
                      className="flex-1 min-w-0 min-h-[36px] px-2 rounded-xl bg-black/60 border border-white/15 focus:border-cyan-400 outline-none text-center font-mono text-sm font-black tracking-[0.18em] text-white uppercase"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleJoin()}
                      className="min-h-[36px] px-3.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-xs font-black cursor-pointer shrink-0"
                    >
                      ورود
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
