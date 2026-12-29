/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Clock,
  Coins,
  Copy,
  Crosshair,
  Crown,
  Flame,
  Gift,
  Globe,
  Heart,
  Home,
  Info,
  LifeBuoy,
  LogOut,
  Mail,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShoppingBag,
  Smartphone,
  Snowflake,
  Sparkles,
  Target,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { AdminModal } from './components/AdminModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { ProfileModal } from './components/ProfileModal';
import { RewardsModal } from './components/RewardsModal';
import { ShopModal, ShopTab } from './components/ShopModal';
import { SupportModal } from './components/SupportModal';
import { SolarStrikerEngine } from './game/engine';
import {
  AccountUser,
  ArenaNetClient,
  fetchAppStatus,
  MatchCosmetics,
  NetLobbyState,
  NetRole,
  OpenRoomInfo,
  RemoteAppStatus,
} from './game/netClient';
import { HERO_ART, IRAN_CUP_ART } from './game/shopArt';
import { BallArt } from './components/ShopVisuals';
import {
  APP_VERSION_CODE,
  BATTLE_PASS_TIERS,
  CREATOR_INFO,
  CUP_ROUND_NAMES,
  Difficulty,
  GameSnapshot,
  getDefaultStats,
  getLeagueInfo,
  getLevelInfo,
  getTodayKey,
  IS_ADMIN_BUILD,
  loadSavedStats,
  MISSIONS,
  POWERUP_META,
  SHOP_ARENAS,
  SHOP_BALLS,
  SHOP_SKINS,
  StrikerSkinId,
} from './game/types';

function safeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

const QUICK_EMOTES = ['آفرین!', 'چه شوتی!', 'ایول!', 'ماشاالله!', 'دمت گرم!', 'آماده‌ای؟'];

const INITIAL_SNAP: GameSnapshot = {
  phase: 'menu',
  mode: '1p',
  difficulty: 'pro',
  cameraPreset: 'broadcast',
  targetScore: 5,
  p1Score: 0,
  p2Score: 0,
  timeRemaining: 90,
  isOvertime: false,
  countdownValue: 3,
  lastScorer: null,
  winner: null,
  ballSpeedKmh: 0,
  rallyCount: 0,
  survivalHits: 0,
  survivalLives: 3,
  cupRound: 0,
  cupCompleted: false,
  p1DashReady: 1,
  p2DashReady: 1,
  p1Super: 0,
  p2Super: 0,
  p1SuperActive: false,
  p2SuperActive: false,
  p1Frozen: false,
  p2Frozen: false,
  p1FireReady: false,
  p2FireReady: false,
  p1MegaTimer: 0,
  p2MegaTimer: 0,
  p1WallTimer: 0,
  p2WallTimer: 0,
  p1SpeedTimer: 0,
  p2SpeedTimer: 0,
  p1CurveTimer: 0,
  p2CurveTimer: 0,
  slowMoTimer: 0,
  goalCallout: null,
  comboBonusCoins: 0,
  newRecord: false,
  banner: null,
  audioMode: 'arena',
  sfxEnabled: true,
  matchFastestKmh: 0,
  lastMatchCoins: 0,
  lastMatchXp: 0,
  lastMatchMmrDelta: 0,
  unclaimedMissions: 0,
  onlineRole: null,
  onlineOpponentName: '',
  onlinePingMs: 0,
  onlineEmote: null,
  feverMode: false,
  stats: typeof window !== 'undefined' ? loadSavedStats() : getDefaultStats(),
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const DIFFICULTY_OPTIONS: { id: Difficulty; label: string }[] = [
  { id: 'easy', label: 'تازه‌کار' },
  { id: 'pro', label: 'حرفه‌ای' },
  { id: 'legend', label: 'اسطوره' },
];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SolarStrikerEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot>(INITIAL_SNAP);
  const [showShop, setShowShop] = useState(false);
  const [showMissions, setShowMissions] = useState(false);
  const [showMulti, setShowMulti] = useState(false);
  const [showRewards, setShowRewards] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [leaderboardView, setLeaderboardView] = useState<'board' | 'server'>('board');
  const [showProfile, setShowProfile] = useState(false);
  const [showSupport, setShowSupport] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [account, setAccount] = useState<AccountUser | null>(null);
  const [remoteStatus, setRemoteStatus] = useState<RemoteAppStatus | null>(null);
  const [shopTab, setShopTab] = useState<ShopTab>('skins');
  const [showCredits, setShowCredits] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [shopFeedback, setShopFeedback] = useState<string | null>(null);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [bypassRotate, setBypassRotate] = useState(false);

  useEffect(() => {
    const checkOrientation = () => {
      setIsPortraitMobile(window.innerHeight > window.innerWidth && window.innerWidth <= 900);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  useEffect(() => {
    let active = true;
    void fetchAppStatus().then((status) => {
      if (active && status) setRemoteStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const [netLobby, setNetLobby] = useState<NetLobbyState | null>(null);
  const [netRole, setNetRole] = useState<NetRole | null>(null);
  const [netPing, setNetPing] = useState(0);
  const [netStatus, setNetStatus] = useState<string | null>(null);
  const [liveRooms, setLiveRooms] = useState<OpenRoomInfo[]>([]);
  const [liveOnlineCount, setLiveOnlineCount] = useState(0);
  const [onlineCosmetics, setOnlineCosmetics] = useState<MatchCosmetics | null>(null);
  const [onlineOppSkin, setOnlineOppSkin] = useState<StrikerSkinId>('striker');
  const netClientRef = useRef<ArenaNetClient | null>(null);
  const netLobbyRef = useRef<NetLobbyState | null>(null);
  const netRoleRef = useRef<NetRole | null>(null);

  if (!netClientRef.current) {
    netClientRef.current = new ArenaNetClient({});
  }

  useEffect(() => {
    netLobbyRef.current = netLobby;
  }, [netLobby]);

  useEffect(() => {
    netRoleRef.current = netRole;
  }, [netRole]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new SolarStrikerEngine(el, (nextSnap) => {
      setSnap(nextSnap);
    });
    engineRef.current = engine;

    const net = netClientRef.current!;
    net.setCallbacks({
      onJoined: ({ role }) => {
        setNetRole(role);
        netRoleRef.current = role;
        setNetStatus(null);
      },
      onLobby: (lobby) => {
        setNetLobby(lobby);
        netLobbyRef.current = lobby;
      },
      onRoomsList: ({ open, onlinePlayers }) => {
        setLiveRooms(open);
        setLiveOnlineCount(onlinePlayers);
      },
      onStart: ({ arenaId, targetScore, matchCosmetics, players }) => {
        const lobby = netLobbyRef.current;
        const role = netRoleRef.current ?? net.role ?? 'p1';
        const opp =
          role === 'p1'
            ? (players?.p2 ?? lobby?.players.p2)
            : (players?.p1 ?? lobby?.players.p1);
        const oppSkinId = (opp?.skin && opp.skin in HERO_ART ? opp.skin : 'striker') as StrikerSkinId;
        const resolvedCosmetics = matchCosmetics ?? lobby?.matchCosmetics ?? null;
        setOnlineOppSkin(oppSkinId);
        setOnlineCosmetics(resolvedCosmetics);
        setShowMulti(false);
        setShowShop(false);
        setShowMissions(false);
        setShowRewards(false);
        setShowLeaderboard(false);
        setNetStatus(null);
        engineRef.current?.startOnlineMatch(
          net,
          role,
          opp?.name || 'حریف آنلاین',
          oppSkinId,
          arenaId,
          targetScore,
          resolvedCosmetics ?? undefined,
        );
      },
      onState: (pkt) => {
        engineRef.current?.applyNetState(pkt);
      },
      onPing: (ms) => {
        setNetPing(ms);
        engineRef.current?.setOnlinePing(ms);
      },
      onEmote: ({ role, text }) => {
        engineRef.current?.showOnlineEmote(role, text);
      },
      onPeerLeft: (msg) => {
        setNetStatus(msg);
        engineRef.current?.leaveOnlineMatch();
        setShowMulti(true);
      },
      onError: (msg) => {
        setNetStatus(msg);
      },
      onClose: () => {
        setNetLobby(null);
        setNetRole(null);
        netLobbyRef.current = null;
        netRoleRef.current = null;
      },
    });

    return () => {
      net.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const focus = showShop
      ? shopTab === 'skins'
        ? 'skin'
        : shopTab === 'balls'
          ? 'ball'
          : shopTab === 'fx'
            ? 'fx'
            : 'arena'
      : 'none';
    engineRef.current?.setShopFocus(focus);
  }, [showShop, shopTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && showShop) {
        engineRef.current?.clearShopPreview();
        setShowShop(false);
      }
      if (e.code === 'Escape' && showMissions) setShowMissions(false);
      if (e.code === 'Escape' && showRewards) setShowRewards(false);
      if (e.code === 'Escape' && showLeaderboard) setShowLeaderboard(false);
      if (e.code === 'Escape' && showProfile) setShowProfile(false);
      if (e.code === 'Escape' && showSupport) setShowSupport(false);
      if (e.code === 'Escape' && showAdmin) setShowAdmin(false);
      if (e.code === 'Escape' && showMulti && !netLobbyRef.current) setShowMulti(false);
      if (e.code === 'Escape' && showCredits) setShowCredits(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showShop, showMissions, showRewards, showLeaderboard, showProfile, showSupport, showAdmin, showMulti, showCredits]);

  const handleLeaveOnline = () => {
    netClientRef.current?.leaveRoom();
    setNetLobby(null);
    setNetRole(null);
    setOnlineCosmetics(null);
    netLobbyRef.current = null;
    netRoleRef.current = null;
    setNetStatus(null);
    engineRef.current?.leaveOnlineMatch();
  };

  const showNotice = (msg: string) => {
    setShopFeedback(msg);
    window.setTimeout(() => {
      setShopFeedback((prev) => (prev === msg ? null : prev));
    }, 1800);
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(CREATOR_INFO.email);
    } catch {
      // Clipboard may be restricted in iframe.
    }
    setCopiedEmail(true);
    window.setTimeout(() => setCopiedEmail(false), 2200);
  };

  const renderPowerIcon = (type: string) => {
    if (type === 'fire') return <Flame className="w-4 h-4 text-orange-400" />;
    if (type === 'ice') return <Snowflake className="w-4 h-4 text-sky-400" />;
    if (type === 'mega') return <Shield className="w-4 h-4 text-purple-400" />;
    if (type === 'lightning') return <Zap className="w-4 h-4 text-cyan-400" />;
    if (type === 'wall') return <Shield className="w-4 h-4 text-emerald-400" />;
    if (type === 'slowmo') return <Clock className="w-4 h-4 text-indigo-400" />;
    if (type === 'curve') return <Crosshair className="w-4 h-4 text-rose-400" />;
    return <Sparkles className="w-4 h-4 text-yellow-300" />;
  };

  const isMatchActive =
    snap.phase === 'countdown' ||
    snap.phase === 'playing' ||
    snap.phase === 'goal' ||
    snap.phase === 'paused';

  const currentArena = SHOP_ARENAS.find((a) => a.id === snap.stats.equippedArena) ?? SHOP_ARENAS[0];
  const equippedSkin = SHOP_SKINS.find((s) => s.id === snap.stats.equippedSkin) ?? SHOP_SKINS[0];
  const levelInfo = getLevelInfo(snap.stats.xp);
  const leagueInfo = getLeagueInfo(snap.stats.mmr);
  const todayKey = getTodayKey();
  const hasPassClaimable = BATTLE_PASS_TIERS.some(
    (t) => levelInfo.level >= t.reqLevel && !snap.stats.battlePassClaimed.includes(t.tier),
  );
  const hasDailyOrSpin =
    snap.stats.lastDailyClaim !== todayKey || snap.stats.lastFreeSpinDay !== todayKey || hasPassClaimable;
  const isOnline = snap.mode === 'online';
  const isGuest = isOnline && snap.onlineRole === 'p2';
  const myScore = isGuest ? snap.p2Score : snap.p1Score;
  const oppScore = isGuest ? snap.p1Score : snap.p2Score;
  const myDashReady = isGuest ? snap.p2DashReady : snap.p1DashReady;
  const mySuper = isGuest ? snap.p2Super : snap.p1Super;
  const myFireReady = isGuest ? snap.p2FireReady : snap.p1FireReady;
  const myFrozen = isGuest ? snap.p2Frozen : snap.p1Frozen;
  const myCurveTimer = isGuest ? snap.p2CurveTimer : snap.p1CurveTimer;
  const myWon = snap.winner === (isGuest ? 'p2' : 'p1');
  const streakMult = Math.min(2.5, 1 + Math.max(0, snap.stats.streak - 1) * 0.25);
  const needsForceUpdate = Boolean(
    !IS_ADMIN_BUILD &&
      remoteStatus?.forceUpdate &&
      APP_VERSION_CODE < (remoteStatus.minVersionCode || 1),
  );
  const isMaintenance = Boolean(!IS_ADMIN_BUILD && remoteStatus?.maintenanceMode);
  const safeUpdateUrl = safeExternalUrl(remoteStatus?.updateUrl);
  const anyModalOpen =
    showShop || showMissions || showMulti || showRewards || showLeaderboard || showProfile || showSupport || showAdmin;

  return (
    <div className="relative w-screen h-dvh overflow-hidden bg-[#0b0912] text-zinc-100">
      {/* Isolated Live 3D Arena Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Fever Mode Overdrive Edge Vignette */}
      {isMatchActive && snap.feverMode && (
        <div
          className="pointer-events-none fixed inset-0 z-10 animate-pulse"
          style={{ boxShadow: 'inset 0 0 110px rgba(249, 115, 22, 0.42)' }}
        />
      )}

      {/* Subtle Slow-Motion Time-Warp Edge Vignette */}
      {isMatchActive && snap.slowMoTimer > 0 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-300"
          style={{ boxShadow: 'inset 0 0 90px rgba(99, 102, 241, 0.45)' }}
        />
      )}

      {/* Top Scoreboard HUD + Live Super Gauge */}
      {isMatchActive && (
        <header
          className="pointer-events-none fixed top-0 inset-x-0 z-20 flex flex-col items-center gap-1.5 px-3"
          style={{ paddingTop: 'max(0.65rem, env(safe-area-inset-top))' }}
        >
          {/* Compact Horizontal Floating Controls (top-left) */}
          <div
            className="pointer-events-auto fixed left-2.5 sm:left-4 z-20 flex flex-row items-center gap-1 p-1 rounded-2xl border border-white/15 shadow-lg"
            style={{ top: 'max(0.65rem, env(safe-area-inset-top))', backgroundColor: 'rgba(11, 13, 20, 0.86)' }}
          >
            <button
              type="button"
              onClick={() => (isOnline ? handleLeaveOnline() : engineRef.current?.togglePause())}
              aria-label={isOnline ? 'خروج از اتاق' : 'توقف'}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {isOnline ? (
                <LogOut className="w-3.5 h-3.5 text-rose-400" />
              ) : snap.phase === 'paused' ? (
                <Play className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Pause className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.cycleAudioMode()}
              aria-label="تغییر صدا"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {snap.audioMode !== 'mute' ? (
                <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
              )}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.cycleCameraPreset()}
              aria-label="تغییر دوربین"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-amber-400" />
            </button>
          </div>

          <div
            className="pointer-events-auto flex items-center gap-3 sm:gap-6 px-3.5 sm:px-6 py-1.5 sm:py-2 rounded-2xl border border-white/15 shadow-xl"
            style={{ backgroundColor: 'rgba(11, 13, 20, 0.88)' }}
          >
            <div className="flex items-center gap-2 min-w-[54px] sm:min-w-[74px]">
              <div className="w-2 h-7 sm:w-2.5 sm:h-8 rounded-full bg-cyan-400" />
              <div className="text-right leading-tight">
                <div className="text-[10px] sm:text-[11px] font-medium text-cyan-300 whitespace-nowrap truncate max-w-[74px]">
                  {isOnline ? snap.stats.playerName : snap.mode === '2p' ? 'بازیکن ۱' : snap.mode === 'survival' ? 'دفاع' : 'تو'}
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-white tabular-nums leading-none">
                  {snap.mode === 'survival' ? snap.survivalHits : myScore}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center px-2.5 sm:px-3 border-x border-white/10 min-w-[82px] sm:min-w-[100px]">
              {snap.mode === 'survival' ? (
                <div className="flex items-center gap-1">
                  {[0, 1, 2].map((i) => (
                    <Heart
                      key={i}
                      className={`w-4 h-4 ${
                        i < snap.survivalLives ? 'fill-rose-500 text-rose-400' : 'text-zinc-600'
                      }`}
                    />
                  ))}
                </div>
              ) : (
                <span
                  className={`text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap ${
                    snap.isOvertime
                      ? 'text-orange-400'
                      : snap.timeRemaining <= 15
                        ? 'text-rose-400'
                        : 'text-white'
                  }`}
                >
                  {snap.isOvertime ? 'گل طلایی!' : formatTime(snap.timeRemaining)}
                </span>
              )}
              <span className="text-[9px] sm:text-[10px] text-zinc-400 tabular-nums whitespace-nowrap mt-0.5">
                {snap.rallyCount >= 3 ? `×${snap.rallyCount} · ` : ''}
                {snap.ballSpeedKmh} ک/س
              </span>
            </div>

            <div className="flex items-center gap-2 min-w-[54px] sm:min-w-[74px] justify-end">
              <div className="text-left leading-tight">
                <div className="text-[10px] sm:text-[11px] font-medium text-amber-300 whitespace-nowrap truncate max-w-[74px]">
                  {isOnline ? snap.onlineOpponentName || 'حریف آنلاین' : snap.mode === '2p' ? 'بازیکن ۲' : snap.mode === 'survival' ? 'رکورد' : 'رقیب'}
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-white tabular-nums leading-none">
                  {snap.mode === 'survival' ? snap.stats.bestSurvivalRally : oppScore}
                </div>
              </div>
              <div className="w-2 h-7 sm:w-2.5 sm:h-8 rounded-full bg-amber-400" />
            </div>
          </div>

          {/* Tournament Round / Online Ping / Fever / Slow-Mo Badges */}
          {(snap.mode === 'cup' || isOnline || snap.slowMoTimer > 0 || snap.feverMode) && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {isOnline && (
                <div
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-emerald-400/45 text-[10px] font-bold text-emerald-300"
                  style={{ backgroundColor: 'rgba(6, 20, 14, 0.88)' }}
                >
                  <Wifi className="w-3 h-3" />
                  <span dir="ltr" className="tabular-nums">{snap.onlinePingMs || netPing} ms</span>
                </div>
              )}
              {snap.feverMode && (
                <div
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-orange-400/65 text-[10px] font-black text-orange-300 animate-pulse"
                  style={{ backgroundColor: 'rgba(34, 12, 6, 0.92)' }}
                >
                  <Flame className="w-3 h-3" />
                  <span>تب داغ!</span>
                </div>
              )}
              {snap.mode === 'cup' && (
                <div
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-amber-400/45 text-[10px] font-bold text-amber-300"
                  style={{ backgroundColor: 'rgba(20, 14, 6, 0.88)' }}
                >
                  <Crown className="w-3 h-3" />
                  <span>{CUP_ROUND_NAMES[snap.cupRound] ?? 'جام قهرمانی'}</span>
                </div>
              )}
              {snap.slowMoTimer > 0 && (
                <div
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-indigo-400/55 text-[10px] font-bold text-indigo-300"
                  style={{ backgroundColor: 'rgba(12, 14, 34, 0.9)' }}
                >
                  <Clock className="w-3 h-3" />
                  <span className="tabular-nums">صحنه آهسته {snap.slowMoTimer.toFixed(1)}s</span>
                </div>
              )}
            </div>
          )}

          {/* Sleek Super Shot Charge Bar */}
          {snap.mode !== '2p' && (
            <div className="flex items-center gap-2 w-48 sm:w-60 px-2.5 py-1 rounded-full border border-white/12" style={{ backgroundColor: 'rgba(11, 13, 20, 0.85)' }}>
              <Flame className={`w-3.5 h-3.5 shrink-0 ${mySuper >= 100 ? 'text-amber-300 animate-pulse' : 'text-zinc-500'}`} />
              <div className="flex-1 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    mySuper >= 100
                      ? 'bg-gradient-to-r from-amber-300 via-orange-400 to-yellow-200'
                      : 'bg-gradient-to-r from-cyan-400 to-amber-400'
                  }`}
                  style={{ width: `${Math.min(100, mySuper)}%` }}
                />
              </div>
              <span className={`text-[9px] font-extrabold tabular-nums whitespace-nowrap ${mySuper >= 100 ? 'text-amber-300' : 'text-zinc-400'}`}>
                {mySuper >= 100 ? 'سوپر!' : `${mySuper}%`}
              </span>
            </div>
          )}
        </header>
      )}

      {/* Floating Online Emote Bubble */}
      {isMatchActive && isOnline && snap.onlineEmote && (
        <div
          key={snap.onlineEmote.id}
          className="pointer-events-none fixed top-28 inset-x-0 z-30 flex justify-center px-4 animate-goal-pop"
        >
          <div
            className="px-4 py-1.5 rounded-2xl border text-xs font-black shadow-2xl"
            style={{
              backgroundColor: 'rgba(12, 14, 24, 0.94)',
              borderColor: snap.onlineEmote.role === snap.onlineRole ? '#22d3ee' : '#fbbf24',
              color: snap.onlineEmote.role === snap.onlineRole ? '#67e8f9' : '#fcd34d',
            }}
          >
            {snap.onlineEmote.role === snap.onlineRole ? snap.stats.playerName : snap.onlineOpponentName}: {snap.onlineEmote.text}
          </div>
        </div>
      )}

      {/* Online Quick Emote Strip */}
      {snap.phase === 'playing' && isOnline && (
        <div
          className="fixed left-2.5 sm:left-4 z-20 flex flex-col gap-1"
          style={{ bottom: 'max(4.4rem, calc(env(safe-area-inset-bottom) + 4rem))' }}
        >
          {QUICK_EMOTES.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => engineRef.current?.sendOnlineEmote(text)}
              className="px-2.5 py-1 rounded-xl border border-white/15 text-[10px] font-bold text-zinc-200 hover:text-amber-300 hover:border-amber-400/50 cursor-pointer text-right"
              style={{ backgroundColor: 'rgba(10, 12, 22, 0.8)' }}
            >
              {text}
            </button>
          ))}
        </div>
      )}

      {/* Active Power-Up Callout */}
      {isMatchActive && snap.banner && (
        <div
          key={snap.banner.id}
          className="pointer-events-none fixed top-[84px] inset-x-0 z-20 flex justify-center px-4 animate-goal-pop"
        >
          <div
            className="flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs font-bold shadow-lg"
            style={{
              backgroundColor: 'rgba(13, 15, 24, 0.92)',
              borderColor: POWERUP_META[snap.banner.type].cssColor,
            }}
          >
            {renderPowerIcon(snap.banner.type)}
            <span className="text-white">{snap.banner.label}</span>
            <span aria-hidden="true" className="text-zinc-500">·</span>
            <span className={snap.banner.owner === 'p1' ? 'text-cyan-300' : 'text-amber-300'}>
              {snap.banner.owner === 'p1'
                ? snap.mode === '2p' ? 'بازیکن ۱' : 'برای تو'
                : snap.mode === '2p' ? 'بازیکن ۲' : 'برای رقیب'}
            </span>
          </div>
        </div>
      )}

      {/* Local Player Status Alert */}
      {snap.phase === 'playing' && (myFireReady || myFrozen || myCurveTimer > 0) && (
        <div className="pointer-events-none fixed bottom-20 left-4 z-20 flex flex-col gap-1.5">
          {myFireReady && (
            <div
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-orange-400/60 text-xs font-bold text-orange-300"
              style={{ backgroundColor: 'rgba(20, 10, 6, 0.88)' }}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>ضربه آتشین آماده!</span>
            </div>
          )}
          {myCurveTimer > 0 && (
            <div
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-rose-400/60 text-xs font-bold text-rose-300"
              style={{ backgroundColor: 'rgba(28, 8, 16, 0.88)' }}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="tabular-nums">لیزر هوشمند {myCurveTimer.toFixed(1)}s</span>
            </div>
          )}
          {myFrozen && (
            <div
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-sky-400/60 text-xs font-bold text-sky-300"
              style={{ backgroundColor: 'rgba(8, 20, 32, 0.88)' }}
            >
              <Snowflake className="w-3.5 h-3.5" />
              <span>یخ زدی!</span>
            </div>
          )}
        </div>
      )}

      {/* P2 Dash & Status in Local 2P Mode */}
      {snap.phase === 'playing' && snap.mode === '2p' && (
        <div className="pointer-events-none fixed top-20 right-4 z-20 flex flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={() => engineRef.current?.triggerDash('p2')}
            disabled={snap.p2DashReady < 1}
            className={`pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              snap.p2DashReady >= 1
                ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
                : 'bg-zinc-900/90 text-zinc-400 border border-white/10 cursor-not-allowed'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>جهش ۲</span>
            <span className="text-[10px] opacity-80 tabular-nums">
              {snap.p2DashReady >= 1 ? 'آماده' : `${Math.round(snap.p2DashReady * 100)}%`}
            </span>
          </button>
          {snap.p2FireReady && (
            <div
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-orange-400/60 text-xs font-bold text-orange-300"
              style={{ backgroundColor: 'rgba(20, 10, 6, 0.88)' }}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>آتشین ۲</span>
            </div>
          )}
          {snap.p2Frozen && (
            <div
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-sky-400/60 text-xs font-bold text-sky-300"
              style={{ backgroundColor: 'rgba(8, 20, 32, 0.88)' }}
            >
              <Snowflake className="w-3.5 h-3.5" />
              <span>بازیکن ۲ یخ زد</span>
            </div>
          )}
        </div>
      )}

      {/* Pre-Match VS Face-Off + Countdown with Real Hero Portraits & Shared Winning Ball */}
      {snap.phase === 'countdown' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center gap-3 px-4">
          <div
            className="animate-goal-pop flex items-center gap-3.5 sm:gap-7 px-4 sm:px-6 py-3 rounded-2xl border border-white/20 shadow-2xl"
            style={{ backgroundColor: 'rgba(8, 10, 20, 0.94)' }}
          >
            <div className="flex items-center gap-2.5 text-right">
              <div className="w-12 h-12 rounded-xl overflow-hidden border-2 border-cyan-300 bg-black/70 shrink-0">
                <img
                  src={HERO_ART[equippedSkin.id]}
                  alt={equippedSkin.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-black text-white whitespace-nowrap">{snap.stats.playerName}</div>
                <div className="text-[10px] font-bold" style={{ color: leagueInfo.tier.color }}>
                  {equippedSkin.name} · لیگ {leagueInfo.tier.name}
                </div>
              </div>
            </div>

            <div className="text-sm sm:text-lg font-black text-amber-400">در برابر</div>

            <div className="flex items-center gap-2.5 text-left">
              <div>
                <div className="text-xs sm:text-sm font-black text-white whitespace-nowrap">
                  {isOnline ? snap.onlineOpponentName || 'حریف آنلاین' : snap.mode === '2p' ? 'بازیکن ۲' : snap.difficulty === 'legend' ? 'ربات اسطوره' : snap.difficulty === 'pro' ? 'ربات حرفه‌ای' : 'ربات تازه‌کار'}
                </div>
                <div className="text-[10px] font-bold text-amber-300">
                  {isOnline
                    ? (SHOP_SKINS.find((s) => s.id === onlineOppSkin)?.name ?? 'رقیب')
                    : snap.mode === 'cup'
                      ? CUP_ROUND_NAMES[snap.cupRound]
                      : 'آماده نبرد'}
                </div>
              </div>
              <div className="w-12 h-12 rounded-xl overflow-hidden border-2 border-amber-400 bg-black/70 shrink-0">
                <img
                  src={HERO_ART[isOnline ? onlineOppSkin : snap.difficulty === 'legend' ? 'titan' : snap.difficulty === 'pro' ? 'samurai' : 'valkyrie']}
                  alt="ربات حریف"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>
          </div>

          {isOnline && onlineCosmetics && (() => {
            const winBall = SHOP_BALLS.find((b) => b.id === onlineCosmetics.ball) ?? SHOP_BALLS[0];
            return (
              <div
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-amber-400/45 shadow-xl"
                style={{ backgroundColor: 'rgba(14, 16, 28, 0.94)' }}
              >
                <BallArt ballId={winBall.id} size={34} />
                <div className="text-[11px] font-black text-white whitespace-nowrap">
                  توپ مسابقه: <span className="text-amber-300">{winBall.name}</span>
                  <span className="text-zinc-400 font-bold"> · از {onlineCosmetics.ballOwnerName}</span>
                </div>
              </div>
            );
          })()}

          <div key={snap.countdownValue} className="animate-goal-pop text-center">
            <div className="text-6xl sm:text-7xl font-black text-amber-400 tabular-nums" style={{ textShadow: '0 6px 24px rgba(0,0,0,0.85)' }}>
              {snap.countdownValue}
            </div>
            <p className="mt-0.5 text-xs font-black text-white">چشم به توپ!</p>
          </div>
        </div>
      )}

      {/* Goal Celebration */}
      {snap.phase === 'goal' && snap.lastScorer && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center px-4">
          <div
            className="animate-goal-pop px-9 py-5 rounded-2xl border text-center shadow-2xl"
            style={{
              backgroundColor: 'rgba(10, 12, 20, 0.9)',
              borderColor: snap.lastScorer === 'p1' ? '#22d3ee' : '#f59e0b',
            }}
          >
            <div
              className={`text-4xl sm:text-5xl font-extrabold ${
                snap.lastScorer === 'p1' ? 'text-cyan-300' : 'text-amber-400'
              }`}
            >
              گل!
            </div>
            <p className="mt-1.5 text-sm font-semibold text-white">
              {snap.goalCallout ??
                (snap.lastScorer === 'p1'
                  ? snap.mode === '2p' ? 'تور حریف لرزید — بازیکن ۱!' : 'چه شوتی زدی! +۲۰ سکه'
                  : snap.mode === '2p' ? 'تور لرزید — بازیکن ۲!' : 'رقیب گل زد، نوبت جبران توئه!')}
            </p>
          </div>
        </div>
      )}

      {/* Subtle Left-Thumb Touch Anchor Hint during Match */}
      {snap.phase === 'playing' && (
        <div
          className="pointer-events-none fixed left-4 z-10 px-3 py-1 rounded-full border border-white/10 text-[10px] font-bold text-zinc-300/80"
          style={{ bottom: 'max(1.1rem, env(safe-area-inset-bottom))', backgroundColor: 'rgba(8, 10, 18, 0.52)' }}
        >
          برای حرکت، انگشتت را روی زمین بکش
        </div>
      )}

      {/* Console Landscape Thumb Action Triggers (Super Shot + Dash) */}
      {snap.phase === 'playing' && (
        <div
          className="fixed right-4 z-20 flex flex-row items-center gap-3"
          style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          {mySuper >= 100 && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                engineRef.current?.triggerSuperShot(isGuest ? 'p2' : 'p1');
              }}
              aria-label="سوپر شوت اتمی"
              className="w-[68px] h-[68px] rounded-full border-2 border-yellow-100 bg-gradient-to-br from-amber-300 to-orange-500 text-zinc-950 flex flex-col items-center justify-center shadow-2xl animate-pulse active:scale-90 cursor-pointer"
            >
              <Flame className="w-6 h-6" />
              <span className="text-[11px] font-black leading-none mt-0.5">سوپر!</span>
            </button>
          )}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              engineRef.current?.triggerDash(isGuest ? 'p2' : 'p1');
            }}
            disabled={myDashReady < 1}
            aria-label="جهش آتشین"
            className={`w-[68px] h-[68px] rounded-full border-2 flex flex-col items-center justify-center shadow-2xl transition-transform active:scale-90 cursor-pointer ${
              myDashReady >= 1
                ? 'bg-cyan-400/95 border-cyan-100 text-zinc-950'
                : 'bg-zinc-900/85 border-white/15 text-zinc-400'
            }`}
          >
            <Zap className="w-6 h-6" />
            <span className="text-[11px] font-black leading-none mt-0.5 tabular-nums">
              {myDashReady >= 1 ? 'جهش' : `${Math.round(myDashReady * 100)}%`}
            </span>
          </button>
        </div>
      )}


      {/* Main Title Overlay — Mobile Landscape Console Layout */}
      {snap.phase === 'menu' && !anyModalOpen && (
        <div className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none">
          {/* Symmetrical 3-Zone Top Bar */}
          <div
            className="flex items-center justify-between gap-2 px-3 sm:px-5 pb-1"
            style={{ paddingTop: 'max(0.55rem, env(safe-area-inset-top))' }}
          >
            {/* Start Zone: Clickable Profile Pill (Name / Numeric ID / League / Coins) */}
            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowProfile(true)}
                className="flex items-center gap-2 min-h-[42px] px-3 rounded-2xl border shadow-lg shrink-0 cursor-pointer hover:brightness-110 transition-all"
                style={{
                  backgroundColor: 'rgba(8, 12, 22, 0.92)',
                  borderColor: account ? 'rgba(45, 212, 191, 0.65)' : leagueInfo.tier.border,
                }}
              >
                <div className="w-7 h-7 rounded-xl bg-teal-400/20 border border-teal-400/45 flex items-center justify-center text-teal-300 shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="text-right leading-tight max-w-[110px]">
                  <div className="text-[11px] font-black text-white truncate">
                    {account?.displayName || snap.stats.playerName}
                  </div>
                  <div className="text-[9px] font-bold text-teal-300 tabular-nums truncate">
                    {account ? `شناسه ${account.numericId}` : 'ورود / ثبت‌نام'}
                  </div>
                </div>
                <span className="w-px h-5 bg-white/15" aria-hidden="true" />
                <span className="inline-flex items-center gap-1 text-xs font-black text-amber-300 tabular-nums">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  {snap.stats.coins}
                </span>
              </button>
            </div>

            {/* Center Zone: Unified Navigation Dock */}
            <div
              className="pointer-events-auto flex items-center gap-0.5 sm:gap-1 p-1 rounded-2xl border border-white/15 shadow-xl overflow-x-auto"
              style={{ backgroundColor: 'rgba(10, 12, 22, 0.9)' }}
            >
              <button
                type="button"
                onClick={() => setShowShop(true)}
                className="inline-flex items-center gap-1 min-h-[34px] px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black text-amber-300 hover:bg-amber-400/18 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>فروشگاه</span>
              </button>

              <button
                type="button"
                onClick={() => setShowRewards(true)}
                className="relative inline-flex items-center gap-1 min-h-[34px] px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black text-fuchsia-200 hover:bg-fuchsia-500/20 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Gift className="w-3.5 h-3.5 text-fuchsia-300" />
                <span>جوایز</span>
                {hasDailyOrSpin && (
                  <span className="absolute top-1 left-1 w-2 h-2 rounded-full bg-rose-500 border border-white" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setLeaderboardView('board');
                  setShowLeaderboard(true);
                }}
                className="inline-flex items-center gap-1 min-h-[34px] px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black text-cyan-200 hover:bg-cyan-500/20 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-300" />
                <span>رده‌بندی</span>
              </button>

              <button
                type="button"
                onClick={() => setShowMissions(true)}
                className="relative inline-flex items-center gap-1 min-h-[34px] px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black text-zinc-200 hover:bg-white/12 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Target className="w-3.5 h-3.5 text-cyan-400" />
                <span>مأموریت</span>
                {snap.unclaimedMissions > 0 && (
                  <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center tabular-nums">
                    {snap.unclaimedMissions}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowSupport(true)}
                className="inline-flex items-center gap-1 min-h-[34px] px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black text-teal-200 hover:bg-teal-500/20 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <LifeBuoy className="w-3.5 h-3.5 text-teal-300" />
                <span>پشتیبانی</span>
              </button>
            </div>

            {/* End Zone: Compact Audio, Creator Info & Admin-Only Panel Button */}
            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              {IS_ADMIN_BUILD && (
                <button
                  type="button"
                  onClick={() => setShowAdmin(true)}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-2xl border border-rose-400/55 bg-rose-500/20 text-xs font-black text-rose-200 hover:bg-rose-500/30 cursor-pointer whitespace-nowrap"
                >
                  <Shield className="w-4 h-4 text-rose-300" />
                  <span className="hidden sm:inline">مدیریت</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => engineRef.current?.cycleAudioMode()}
                className="w-10 h-10 inline-flex items-center justify-center rounded-2xl border border-white/15 text-zinc-200 hover:bg-white/10 hover:text-white cursor-pointer"
                style={{ backgroundColor: 'rgba(10, 12, 18, 0.9)' }}
                aria-label="تغییر صدا"
              >
                {snap.audioMode !== 'mute' ? (
                  <Volume2 className="w-4 h-4 text-cyan-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-zinc-500" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowCredits(true)}
                className="w-10 h-10 inline-flex items-center justify-center rounded-2xl border border-white/15 text-zinc-300 hover:bg-white/10 hover:text-amber-300 cursor-pointer"
                style={{ backgroundColor: 'rgba(10, 12, 18, 0.9)' }}
                aria-label="سازنده بازی"
              >
                <Info className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Polished Landscape Bottom Console Launch Deck */}
          <div
            className="w-full px-3 sm:px-6 pt-8 bg-gradient-to-t from-black/95 via-black/62 to-transparent"
            style={{ paddingBottom: 'max(0.7rem, env(safe-area-inset-bottom))' }}
          >
            <div className="max-w-5xl mx-auto flex flex-col gap-2.5 pointer-events-auto">
              <div className="flex items-end justify-between gap-3">
                <div className="text-right">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-400">
                    <Flame className="w-3.5 h-3.5" />
                    <span>{currentArena.name}</span>
                  </div>
                  <h1
                    className="text-2xl sm:text-4xl font-black text-white tracking-tight leading-none mt-0.5"
                    style={{ textShadow: '0 4px 20px rgba(0, 0, 0, 0.88)' }}
                  >
                    آتش‌میدان
                  </h1>
                  <p className="text-[10px] sm:text-xs font-bold text-teal-200/90 mt-0.5">
                    نبرد توپ‌های آتشین · لیگ {leagueInfo.tier.name}
                  </p>
                </div>

                {liveRooms.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setNetStatus(null);
                      setShowMulti(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[11px] font-black text-emerald-300 cursor-pointer"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span className="tabular-nums">{liveRooms.length} اتاق عمومی باز</span>
                  </button>
                )}
              </div>

              {/* Balanced Mode Strip + Side-by-Side Primary CTAs */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Local Modes */}
                  <div
                    className="inline-flex items-center p-1 rounded-2xl border border-white/15 shadow-lg"
                    style={{ backgroundColor: 'rgba(10, 12, 20, 0.9)' }}
                  >
                    <button
                      type="button"
                      onClick={() => engineRef.current?.setMode('1p')}
                      className={`inline-flex items-center gap-1.5 px-3 h-9 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                        snap.mode === '1p' ? 'bg-cyan-400 text-zinc-950' : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>تک‌نفره</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.setMode('cup')}
                      className={`inline-flex items-center gap-1.5 px-3 h-9 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                        snap.mode === 'cup' ? 'bg-gradient-to-l from-amber-300 to-yellow-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>جام</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.setMode('survival')}
                      className={`inline-flex items-center gap-1.5 px-3 h-9 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                        snap.mode === 'survival' ? 'bg-rose-500 text-white' : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5" />
                      <span>بقا</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.setMode('2p')}
                      className={`inline-flex items-center gap-1.5 px-3 h-9 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                        snap.mode === '2p' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>دونفره گوشی</span>
                    </button>
                  </div>

                  {/* Difficulty (1P & Survival) */}
                  {(snap.mode === '1p' || snap.mode === 'survival') && (
                    <div
                      className="inline-flex items-center p-1 rounded-2xl border border-white/15"
                      style={{ backgroundColor: 'rgba(10, 12, 20, 0.9)' }}
                    >
                      {DIFFICULTY_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => engineRef.current?.setDifficulty(opt.id)}
                          className={`px-3 h-9 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                            snap.difficulty === opt.id
                              ? 'bg-white/18 text-amber-300'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Target Score / Survival Best / Cup Trophy Badge */}
                  {snap.mode === 'cup' ? (
                    <div
                      className="inline-flex items-center gap-2 px-3.5 h-11 rounded-2xl border border-amber-400/40 text-xs font-bold text-amber-300"
                      style={{ backgroundColor: 'rgba(28, 20, 6, 0.9)' }}
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      <span>۳ مرحله تا قهرمانی</span>
                      <span aria-hidden="true" className="text-amber-500/60">·</span>
                      <span className="tabular-nums">جام‌ها: {snap.stats.cupsWon}</span>
                    </div>
                  ) : snap.mode === 'survival' ? (
                    <div
                      className="inline-flex items-center gap-1.5 px-3.5 h-11 rounded-2xl border border-rose-400/35 text-xs font-bold text-rose-300"
                      style={{ backgroundColor: 'rgba(28, 10, 16, 0.9)' }}
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      <span className="tabular-nums">رکورد: {snap.stats.bestSurvivalRally}</span>
                    </div>
                  ) : (
                    <div
                      className="inline-flex items-center gap-1 p-1 rounded-2xl border border-white/15"
                      style={{ backgroundColor: 'rgba(10, 12, 20, 0.9)' }}
                      title="تعداد گل برای برد"
                    >
                      {[3, 5, 7].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => engineRef.current?.setTargetScore(n)}
                          className={`w-9 h-9 text-xs font-extrabold tabular-nums rounded-xl transition-colors cursor-pointer ${
                            snap.targetScore === n
                              ? 'bg-white/18 text-cyan-300'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                      <span className="pl-2 pr-1 text-[11px] font-medium text-zinc-400">گل</span>
                    </div>
                  )}
                </div>

                {/* High-Impact Thumb Action Pair */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setNetStatus(null);
                      setShowMulti(true);
                    }}
                    className="min-h-[50px] px-4 sm:px-5 rounded-2xl bg-gradient-to-l from-emerald-500/28 to-cyan-500/22 hover:from-emerald-500/38 hover:to-cyan-500/32 border border-emerald-400/55 text-emerald-100 text-sm font-black inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.97] cursor-pointer shadow-xl shadow-emerald-950/40 whitespace-nowrap"
                  >
                    <Globe className="w-4 h-4 text-emerald-300" />
                    <span>آنلاین / اتاق‌ها</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.startMatch()}
                    className="min-h-[50px] px-7 sm:px-9 rounded-2xl bg-gradient-to-l from-amber-300 via-amber-400 to-orange-400 hover:brightness-105 text-zinc-950 text-base font-black inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.97] cursor-pointer shadow-2xl shadow-amber-500/30 whitespace-nowrap"
                  >
                    {snap.mode === 'cup' ? <Crown className="w-5 h-5" /> : <Play className="w-5 h-5 fill-zinc-950" />}
                    <span>{snap.mode === 'cup' ? 'شروع جام' : 'شروع بازی'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Revamped Shop Modal with 3D Hero Renders, Daily Deal & Live Try-On */}
      {showShop && (
        <ShopModal
          snap={snap}
          shopTab={shopTab}
          setShopTab={setShopTab}
          engine={engineRef.current}
          feedback={shopFeedback}
          onNotice={showNotice}
          onClose={() => {
            engineRef.current?.clearShopPreview();
            setShowShop(false);
          }}
          onOpenRewards={() => {
            engineRef.current?.clearShopPreview();
            setShowShop(false);
            setShowRewards(true);
          }}
        />
      )}

      {/* Real-Time Online / Hotspot LAN IP Multiplayer Modal */}
      {showMulti && netClientRef.current && (
        <MultiplayerModal
          snap={snap}
          netClient={netClientRef.current}
          lobby={netLobby}
          myRole={netRole}
          pingMs={netPing}
          statusMsg={netStatus}
          liveRooms={liveRooms}
          liveOnlineCount={liveOnlineCount}
          onNameChange={(name) => engineRef.current?.setPlayerName(name)}
          onStatus={setNetStatus}
          onOpenVpsSettings={() => {
            setShowMulti(false);
            setLeaderboardView('server');
            setShowLeaderboard(true);
          }}
          onClose={() => {
            if (!netLobby) setShowMulti(false);
          }}
          onLeaveLobby={handleLeaveOnline}
        />
      )}

      {/* 7-Day Daily Rewards, Battle Pass & Jackpot Lucky Wheel Modal */}
      {showRewards && (
        <RewardsModal
          snap={snap}
          engine={engineRef.current}
          onClose={() => setShowRewards(false)}
        />
      )}

      {/* Global Self-Hosted Leaderboard Modal */}
      {showLeaderboard && (
        <LeaderboardModal
          snap={snap}
          engine={engineRef.current}
          initialView={leaderboardView}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {/* Account Profile Modal */}
      {showProfile && (
        <ProfileModal
          snap={snap}
          account={account}
          engine={engineRef.current}
          onAccountChange={setAccount}
          onOpenSupport={() => {
            setShowProfile(false);
            setShowSupport(true);
          }}
          onClose={() => setShowProfile(false)}
        />
      )}

      {/* In-Game Support / Ticket Modal */}
      {showSupport && (
        <SupportModal
          account={account}
          onOpenProfile={() => {
            setShowSupport(false);
            setShowProfile(true);
          }}
          onClose={() => setShowSupport(false)}
        />
      )}

      {/* Creator-Only Admin Modal (Compiled out of public Myket APK) */}
      {IS_ADMIN_BUILD && showAdmin && (
        <AdminModal onClose={() => setShowAdmin(false)} />
      )}

      {/* MISSIONS & CAREER STATS MODAL */}
      {showMissions && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/72"
          onClick={() => setShowMissions(false)}
        >
          <div
            className="relative w-full max-w-xl max-h-[86dvh] flex flex-col rounded-2xl border border-white/15 shadow-2xl overflow-hidden"
            style={{ backgroundColor: 'rgba(11, 14, 22, 0.98)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-cyan-400" />
                <h2 className="text-lg font-extrabold text-white">مأموریت‌ها و آمار</h2>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-xs font-bold text-amber-300">
                  <Coins className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{snap.stats.coins}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMissions(false)}
                  aria-label="بستن"
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {/* Career Stats Grid */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {[
                  { label: 'بردها', value: snap.stats.wins, color: 'text-emerald-300' },
                  { label: 'جام‌ها', value: snap.stats.cupsWon, color: 'text-amber-300' },
                  { label: 'بهترین پیاپی', value: snap.stats.bestStreak, color: 'text-cyan-300' },
                  { label: 'کل گل‌ها', value: snap.stats.totalGoals, color: 'text-white' },
                  { label: 'رکورد بقا', value: snap.stats.bestSurvivalRally, color: 'text-rose-300' },
                  { label: 'تندترین شوت', value: `${snap.stats.fastestShotKmh}`, color: 'text-orange-300' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-center"
                  >
                    <div className={`text-xl font-black tabular-nums ${stat.color}`}>{stat.value}</div>
                    <div className="text-[10px] text-zinc-400 mt-0.5">{stat.label}</div>
                  </div>
                ))}
              </div>

              {/* Mission Cards */}
              <div className="space-y-2.5">
                {MISSIONS.map((m) => {
                  const rawProg = snap.stats.missionProgress[m.id] || 0;
                  const prog = Math.min(m.target, rawProg);
                  const pct = Math.min(100, (prog / m.target) * 100);
                  const done = rawProg >= m.target;
                  const claimed = snap.stats.missionClaimed.includes(m.id);
                  return (
                    <div
                      key={m.id}
                      className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                        done && !claimed
                          ? 'border-amber-400/60 bg-amber-400/10'
                          : 'border-white/10 bg-white/5'
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs sm:text-sm font-bold text-white truncate">{m.title}</span>
                          <span className="text-[10px] font-bold text-amber-300 shrink-0 tabular-nums">
                            +{m.reward} سکه · +{m.xp} تجربه
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                claimed ? 'bg-emerald-400' : done ? 'bg-amber-400' : 'bg-cyan-400'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-bold text-zinc-400 tabular-nums shrink-0">
                            {prog}/{m.target}
                          </span>
                        </div>
                      </div>

                      {claimed ? (
                        <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-[11px] font-bold shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          <span>گرفته شد</span>
                        </div>
                      ) : done ? (
                        <button
                          type="button"
                          onClick={() => engineRef.current?.claimMission(m.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[11px] font-black shrink-0 cursor-pointer"
                        >
                          <Gift className="w-3.5 h-3.5" />
                          <span>دریافت</span>
                        </button>
                      ) : (
                        <span className="text-[10px] font-semibold text-zinc-500 shrink-0">در جریان</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {snap.phase === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/55">
          <div
            className="w-full max-w-xs rounded-2xl border border-white/15 p-6 text-center shadow-2xl"
            style={{ backgroundColor: 'rgba(13, 15, 24, 0.96)' }}
          >
            <h2 className="text-xl font-bold text-white">توقف مسابقه</h2>
            <p className="mt-1.5 text-xs text-zinc-400 tabular-nums">
              {snap.mode === 'survival'
                ? `دفاع تا اینجا: ${snap.survivalHits}`
                : `نتیجه تا اینجا: ${snap.p1Score} - ${snap.p2Score}`}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-bold cursor-pointer"
              >
                <Play className="w-4 h-4 fill-zinc-950" />
                <span>ادامه</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startMatch()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>شروع از اول</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-white/15 hover:border-white/30 text-zinc-300 text-sm font-medium cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>برگشت به منو</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over / Victory / Cup Progression */}
      {snap.phase === 'gameover' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/62">
          <div
            className="animate-goal-pop w-full max-w-sm rounded-2xl border border-white/15 p-7 text-center shadow-2xl"
            style={{ backgroundColor: 'rgba(13, 15, 24, 0.96)' }}
          >
            {snap.mode === 'cup' && snap.cupCompleted ? (
              <div className="w-28 h-28 mx-auto mb-3 rounded-2xl overflow-hidden border-2 border-amber-300/60 shadow-2xl bg-black/70">
                <img
                  src={IRAN_CUP_ART}
                  alt="جام قهرمانی آتش‌میدان"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <Trophy
                className={`w-11 h-11 mx-auto mb-3 ${
                  myWon ? 'text-amber-400' : 'text-zinc-400'
                }`}
              />
            )}
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              {snap.mode === 'cup'
                ? snap.cupCompleted
                  ? 'قهرمان بزرگ جام شدی!'
                  : snap.winner === 'p1'
                    ? `صعود از ${CUP_ROUND_NAMES[snap.cupRound] ?? 'این مرحله'}!`
                    : 'حذف از جام — دوباره بجنگ!'
                : snap.mode === 'survival'
                  ? 'پایان حالت بقا!'
                  : isOnline
                    ? myWon ? 'حریف آنلاین رو بردی!' : 'باختی — انتقام بگیر!'
                    : snap.mode === '2p'
                      ? snap.winner === 'p1' ? 'بازیکن ۱ قهرمان شد!' : 'بازیکن ۲ قهرمان شد!'
                      : snap.winner === 'p1' ? 'بردی! دمت گرم!' : 'باختی، یه دست دیگه بزن!'}
            </h2>

            {snap.newRecord && (
              <div className="mt-2 inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-[11px] font-black text-rose-300">
                <Sparkles className="w-3 h-3" />
                <span>رکورد جدید ثبت شد!</span>
              </div>
            )}

            <div className="mt-4 flex items-center justify-center gap-6 py-3 rounded-xl bg-black/45 border border-white/10">
              {snap.mode === 'survival' ? (
                <>
                  <div>
                    <div className="text-[11px] text-rose-300">دفاع‌های این دست</div>
                    <div className="text-3xl font-extrabold text-white tabular-nums">{snap.survivalHits}</div>
                  </div>
                  <span className="text-xl text-zinc-600">·</span>
                  <div>
                    <div className="text-[11px] text-amber-300">بهترین رکورد</div>
                    <div className="text-3xl font-extrabold text-amber-300 tabular-nums">{snap.stats.bestSurvivalRally}</div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <div className="text-[11px] text-cyan-300">
                      {isOnline ? snap.stats.playerName : snap.mode === '2p' ? 'بازیکن ۱' : 'تو'}
                    </div>
                    <div className="text-3xl font-extrabold text-white tabular-nums">{myScore}</div>
                  </div>
                  <span className="text-xl text-zinc-600">-</span>
                  <div>
                    <div className="text-[11px] text-amber-300">
                      {isOnline ? snap.onlineOpponentName || 'حریف' : snap.mode === '2p' ? 'بازیکن ۲' : 'رقیب'}
                    </div>
                    <div className="text-3xl font-extrabold text-white tabular-nums">{oppScore}</div>
                  </div>
                </>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/35 text-xs font-bold text-amber-300">
                <Coins className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  {snap.mode === 'cup' && snap.cupCompleted
                    ? `+${snap.lastMatchCoins} سکه (قهرمانی!)`
                    : `+${snap.lastMatchCoins} سکه`}
                </span>
              </div>
              {snap.lastMatchXp > 0 && (
                <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-cyan-400/15 border border-cyan-400/35 text-xs font-bold text-cyan-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span className="tabular-nums">+{snap.lastMatchXp} تجربه</span>
                </div>
              )}
              {snap.lastMatchMmrDelta !== 0 && (
                <div
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border text-xs font-black tabular-nums ${
                    snap.lastMatchMmrDelta > 0
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                      : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>
                    {snap.lastMatchMmrDelta > 0 ? `+${snap.lastMatchMmrDelta}` : snap.lastMatchMmrDelta} لیگ · {leagueInfo.tier.name}
                  </span>
                </div>
              )}
              {snap.stats.streak >= 2 && myWon && (
                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-500/20 border border-orange-400/45 text-[11px] font-black text-orange-300">
                  <Flame className="w-3 h-3" />
                  <span className="tabular-nums">×{streakMult.toFixed(2).replace(/\.00$/, '')} ضریب برد!</span>
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center justify-center gap-4 text-xs text-zinc-400">
              <span className="tabular-nums">تندترین شوت: {snap.matchFastestKmh} ک/س</span>
              {(snap.mode === '1p' || snap.mode === 'cup' || isOnline) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">پیاپی: {snap.stats.streak}</span>
                </>
              )}
            </div>

            <div className="mt-5 flex flex-col gap-2">
              {isOnline ? (
                <button
                  type="button"
                  onClick={() => netClientRef.current?.requestRematch()}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-sm font-black cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>بازی دوباره</span>
                </button>
              ) : snap.mode === 'cup' && snap.winner === 'p1' && !snap.cupCompleted ? (
                <button
                  type="button"
                  onClick={() => engineRef.current?.nextCupRound()}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-black cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  <span>مرحله بعد: {CUP_ROUND_NAMES[snap.cupRound + 1] ?? 'فینال بزرگ جام'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => engineRef.current?.startMatch()}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-extrabold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{snap.mode === 'cup' ? 'جام جدید' : 'انتقام / بازی دوباره'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isOnline) handleLeaveOnline();
                  else engineRef.current?.returnToMenu();
                  setShowShop(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-amber-300 text-sm font-bold cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>رفتن به فروشگاه</span>
              </button>
              <button
                type="button"
                onClick={() => (isOnline ? handleLeaveOnline() : engineRef.current?.returnToMenu())}
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl border border-white/15 hover:border-white/30 text-zinc-300 text-xs font-medium cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                <span>{isOnline ? 'خروج به منو' : 'منوی اصلی'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Creator Credits Modal */}
      {showCredits && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/72"
          onClick={() => setShowCredits(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl border border-white/15 p-6 shadow-2xl text-center"
            style={{ backgroundColor: 'rgba(13, 15, 24, 0.98)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowCredits(false)}
              aria-label="بستن"
              className="absolute top-3.5 left-3.5 w-8 h-8 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center mx-auto mb-3">
              <Flame className="w-6 h-6 text-amber-400" />
            </div>
            <h3 className="text-xl font-extrabold text-white">سازنده بازی</h3>
            <p className="mt-1 text-xs text-zinc-400">آتش‌میدان — نبرد توپ‌های آتشین</p>

            <div className="mt-5 p-4 rounded-xl bg-black/45 border border-white/10 text-right space-y-3">
              <div>
                <div className="text-[11px] text-zinc-500">نام سازنده</div>
                <div className="text-base font-bold text-white mt-0.5">{CREATOR_INFO.name}</div>
              </div>
              <div className="pt-3 border-t border-white/10">
                <div className="text-[11px] text-zinc-500">ایمیل ارتباطی</div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span dir="ltr" className="text-sm font-medium text-amber-300 truncate">
                    {CREATOR_INFO.email}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white cursor-pointer shrink-0"
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>کپی شد</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>کپی</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <a
              href={`mailto:${CREATOR_INFO.email}`}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-bold"
            >
              <Mail className="w-4 h-4" />
              <span>ارسال ایمیل</span>
            </a>
          </div>
        </div>
      )}

      {/* Force Update Blocking Overlay */}
      {needsForceUpdate && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-5 text-center"
          style={{ backgroundColor: 'rgba(6, 8, 16, 0.98)' }}
        >
          <div className="w-full max-w-sm p-6 rounded-3xl border border-amber-400/50 bg-[#0d1120] space-y-4 shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-amber-400/15 border border-amber-400/45 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8 text-amber-400" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-black text-white">
                {remoteStatus?.updateTitle || 'به‌روزرسانی اجباری آتش‌میدان'}
              </h2>
              <p className="text-xs leading-6 text-zinc-300">
                {remoteStatus?.updateMessage ||
                  'برای ادامه بازی و دسترسی به سرور آنلاین، لطفاً آخرین نسخه را از مایکت دریافت کنید.'}
              </p>
              {remoteStatus?.latestVersionName && (
                <p className="text-[11px] font-bold text-amber-300 tabular-nums">
                  نسخه جدید: {remoteStatus.latestVersionName}
                </p>
              )}
            </div>
            {safeUpdateUrl && (
              <a
                href={safeUpdateUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full py-3 rounded-2xl bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950 text-sm font-black"
              >
                دریافت نسخه جدید از مایکت
              </a>
            )}
          </div>
        </div>
      )}

      {/* Maintenance Mode Blocking Overlay */}
      {!needsForceUpdate && isMaintenance && (
        <div
          className="fixed inset-0 z-[94] flex items-center justify-center p-5 text-center"
          style={{ backgroundColor: 'rgba(6, 8, 16, 0.98)' }}
        >
          <div className="w-full max-w-sm p-6 rounded-3xl border border-rose-400/50 bg-[#120d1a] space-y-4 shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-400/45 flex items-center justify-center mx-auto">
              <Wrench className="w-8 h-8 text-rose-400" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-black text-white">سرور در حال به‌روزرسانی است</h2>
              <p className="text-xs leading-6 text-zinc-300">
                {remoteStatus?.maintenanceMessage ||
                  'برای بهبود کیفیت و سرعت بازی، سرور به‌صورت موقت در حال ارتقا است. لطفاً کمی بعد دوباره تلاش کنید.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Mobile-Only Landscape Orientation Gate (shown in narrow portrait mode) */}
      {isPortraitMobile && !bypassRotate && (
        <div
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center p-6 text-center gap-5"
          style={{ backgroundColor: 'rgba(8, 10, 18, 0.98)' }}
        >
          <div className="w-20 h-20 rounded-3xl border-2 border-amber-400/60 bg-amber-400/10 flex items-center justify-center">
            <Smartphone className="w-10 h-10 text-amber-400 rotate-90" />
          </div>
          <div className="space-y-2 max-w-xs">
            <h2 className="text-2xl font-black text-white">گوشی را افقی بچرخانید</h2>
            <p className="text-xs leading-relaxed text-zinc-300">
              بازی آتش‌میدان مخصوص موبایل و در حالت افقی طراحی شده است تا بهترین کنترل و روان‌ترین اجرا را تجربه کنید.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setBypassRotate(true)}
            className="min-h-[42px] px-5 rounded-xl border border-white/15 text-xs font-bold text-zinc-400 hover:text-white cursor-pointer"
          >
            ادامه در همین حالت
          </button>
        </div>
      )}
    </div>
  );
}
