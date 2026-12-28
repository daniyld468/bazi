/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Copy,
  Download,
  Flame,
  Home,
  Lock,
  Mail,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShoppingBag,
  Snowflake,
  Sparkles,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { SolarStrikerEngine } from './game/engine';
import type { AudioMode } from './game/soundEngine';
import {
  CameraPreset,
  CREATOR_INFO,
  Difficulty,
  GameSnapshot,
  getDefaultStats,
  loadSavedStats,
  POWERUP_META,
  SHOP_ARENAS,
  SHOP_BALLS,
  SHOP_SKINS,
} from './game/types';
import { usePWAInstall } from './hooks/usePWAInstall';

type ShopTab = 'arenas' | 'skins' | 'balls';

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
  p1DashReady: 1,
  p2DashReady: 1,
  p1Frozen: false,
  p2Frozen: false,
  p1FireReady: false,
  p2FireReady: false,
  p1MegaTimer: 0,
  p2MegaTimer: 0,
  banner: null,
  audioMode: 'arena',
  sfxEnabled: true,
  matchFastestKmh: 0,
  lastMatchCoins: 0,
  stats: typeof window !== 'undefined' ? loadSavedStats() : getDefaultStats(),
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const CAMERA_LABELS: Record<CameraPreset, string> = {
  broadcast: 'دوربین سالن',
  behind: 'پشت بازیکن',
  overhead: 'از بالا',
};

const AUDIO_MODE_LABELS: Record<AudioMode, string> = {
  arena: 'جو استادیوم',
  hype: 'ضرب + استادیوم',
  mute: 'بی‌صدا',
};

const DIFFICULTY_OPTIONS: { id: Difficulty; label: string }[] = [
  { id: 'easy', label: 'تازه‌کار' },
  { id: 'pro', label: 'حرفه‌ای' },
  { id: 'legend', label: 'اسطوره' },
];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SolarStrikerEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot>(INITIAL_SNAP);
  const [dockOpen, setDockOpen] = useState(true);
  const [showShop, setShowShop] = useState(false);
  const [shopTab, setShopTab] = useState<ShopTab>('arenas');
  const [showCredits, setShowCredits] = useState(false);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [shopFeedback, setShopFeedback] = useState<string | null>(null);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new SolarStrikerEngine(el, (nextSnap) => {
      setSnap(nextSnap);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') setDockOpen((prev) => !prev);
      if (e.code === 'Escape' && showShop) setShowShop(false);
      if (e.code === 'Escape' && showCredits) setShowCredits(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showShop, showCredits]);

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

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowInstallHelp(true);
    }
  };

  const renderPowerIcon = (type: string) => {
    if (type === 'fire') return <Flame className="w-4 h-4 text-orange-400" />;
    if (type === 'ice') return <Snowflake className="w-4 h-4 text-sky-400" />;
    if (type === 'mega') return <Shield className="w-4 h-4 text-purple-400" />;
    return <Sparkles className="w-4 h-4 text-yellow-300" />;
  };

  const isMatchActive =
    snap.phase === 'countdown' ||
    snap.phase === 'playing' ||
    snap.phase === 'goal' ||
    snap.phase === 'paused';

  const currentArena = SHOP_ARENAS.find((a) => a.id === snap.stats.equippedArena) ?? SHOP_ARENAS[0];

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0912] text-zinc-100">
      {/* Isolated Live 3D Arena Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top Scoreboard HUD */}
      {isMatchActive && (
        <header className="pointer-events-none fixed top-3 inset-x-0 z-20 flex justify-center px-3">
          <div
            className="pointer-events-auto flex items-center gap-4 sm:gap-6 px-4 sm:px-6 py-2 rounded-2xl border border-white/15 shadow-xl"
            style={{ backgroundColor: 'rgba(11, 13, 20, 0.88)' }}
          >
            <div className="flex items-center gap-2.5 min-w-[74px]">
              <div className="w-2.5 h-8 rounded-full bg-cyan-400" />
              <div className="text-right leading-tight">
                <div className="text-[11px] font-medium text-cyan-300 whitespace-nowrap">
                  {snap.mode === '2p' ? 'بازیکن ۱' : 'تو'}
                </div>
                <div className="text-2xl font-extrabold text-white tabular-nums leading-none">
                  {snap.p1Score}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center px-3 border-x border-white/10 min-w-[92px]">
              <span
                className={`text-sm font-bold tabular-nums whitespace-nowrap ${
                  snap.isOvertime
                    ? 'text-orange-400'
                    : snap.timeRemaining <= 15
                      ? 'text-rose-400'
                      : 'text-white'
                }`}
              >
                {snap.isOvertime ? 'گل طلایی!' : formatTime(snap.timeRemaining)}
              </span>
              <span className="text-[10px] text-zinc-400 tabular-nums whitespace-nowrap mt-0.5">
                {snap.rallyCount >= 3 ? `رالی ${snap.rallyCount} · ` : ''}
                {snap.ballSpeedKmh} km/h
              </span>
            </div>

            <div className="flex items-center gap-2.5 min-w-[74px] justify-end">
              <div className="text-left leading-tight">
                <div className="text-[11px] font-medium text-amber-300 whitespace-nowrap">
                  {snap.mode === '2p' ? 'بازیکن ۲' : 'رقیب'}
                </div>
                <div className="text-2xl font-extrabold text-white tabular-nums leading-none">
                  {snap.p2Score}
                </div>
              </div>
              <div className="w-2.5 h-8 rounded-full bg-amber-400" />
            </div>
          </div>
        </header>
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

      {/* P1 Status Alert */}
      {snap.phase === 'playing' && (snap.p1FireReady || snap.p1Frozen) && (
        <div className="pointer-events-none fixed bottom-20 left-4 z-20 flex flex-col gap-1.5">
          {snap.p1FireReady && (
            <div
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-orange-400/60 text-xs font-bold text-orange-300"
              style={{ backgroundColor: 'rgba(20, 10, 6, 0.88)' }}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>ضربه آتشین آماده!</span>
            </div>
          )}
          {snap.p1Frozen && (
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
              {snap.p2DashReady >= 1 ? '(Enter)' : `${Math.round(snap.p2DashReady * 100)}%`}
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

      {/* Countdown */}
      {snap.phase === 'countdown' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
          <div key={snap.countdownValue} className="animate-goal-pop text-center">
            <div className="text-7xl sm:text-8xl font-extrabold text-amber-400 tabular-nums">
              {snap.countdownValue}
            </div>
            <p className="mt-2 text-sm font-bold text-white">چشم به توپ!</p>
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
              {snap.lastScorer === 'p1'
                ? snap.mode === '2p' ? 'تور حریف لرزید — بازیکن ۱!' : 'چه شوتی زدی! +۲۰ سکه'
                : snap.mode === '2p' ? 'تور لرزید — بازیکن ۲!' : 'رقیب گل زد، نوبت جبران توئه!'}
            </p>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      {isMatchActive && (
        <div className="fixed bottom-3 inset-x-0 z-20 flex flex-col items-center pointer-events-none px-3">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="pointer-events-auto mb-1 inline-flex items-center gap-1 px-3 py-0.5 rounded-t-lg border border-b-0 border-white/15 text-[10px] font-medium text-zinc-300 hover:text-white cursor-pointer"
            style={{ backgroundColor: 'rgba(11, 13, 20, 0.88)' }}
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{dockOpen ? 'مخفی' : 'نوار کنترل'}</span>
          </button>

          {dockOpen && (
            <div
              className="pointer-events-auto flex items-center gap-2 sm:gap-3 px-3 py-2 rounded-2xl border border-white/15 shadow-xl max-w-[96vw] overflow-x-auto"
              style={{ backgroundColor: 'rgba(11, 13, 20, 0.92)' }}
            >
              <button
                type="button"
                onClick={() => engineRef.current?.triggerDash('p1')}
                disabled={snap.p1DashReady < 1 || snap.phase !== 'playing'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  snap.p1DashReady >= 1
                    ? 'bg-cyan-400 text-zinc-950 hover:bg-cyan-300'
                    : 'bg-zinc-800 text-zinc-400 cursor-not-allowed'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>جهش</span>
                <span className="text-[10px] opacity-80 tabular-nums">
                  {snap.p1DashReady >= 1 ? '(Space)' : `${Math.round(snap.p1DashReady * 100)}%`}
                </span>
              </button>

              <div className="h-5 w-px bg-white/10 shrink-0" />

              <button
                type="button"
                onClick={() => engineRef.current?.cycleCameraPreset()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5 text-amber-400" />
                <span>{CAMERA_LABELS[snap.cameraPreset]}</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.cycleAudioMode()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="تغییر حال‌وهوای صدا (M)"
              >
                <Volume2 className={`w-3.5 h-3.5 ${snap.audioMode !== 'mute' ? 'text-amber-400' : 'text-zinc-500'}`} />
                <span className="hidden sm:inline">{AUDIO_MODE_LABELS[snap.audioMode]}</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleSfx()}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="صدای ضربه‌ها"
              >
                {snap.sfxEnabled ? (
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
                )}
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="توقف (Esc)"
              >
                {snap.phase === 'paused' ? (
                  <Play className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Pause className="w-3.5 h-3.5 text-zinc-200" />
                )}
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="منو"
              >
                <Home className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Title Overlay — Open unobstructed 3D stadium */}
      {snap.phase === 'menu' && (
        <div className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none">
          {/* Minimal Top Bar */}
          <div className="flex items-center justify-between gap-3 p-4 sm:p-6">
            <div className="pointer-events-auto flex items-center gap-2">
              <div
                className="flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-amber-400/30 text-sm font-bold text-amber-300"
                style={{ backgroundColor: 'rgba(10, 12, 18, 0.86)' }}
              >
                <Coins className="w-4 h-4 text-amber-400" />
                <span className="tabular-nums">{snap.stats.coins}</span>
              </div>

              <button
                type="button"
                onClick={() => setShowShop(true)}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-amber-400/45 text-xs font-extrabold text-amber-300 hover:bg-amber-400/15 transition-colors cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: 'rgba(16, 13, 8, 0.88)' }}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>فروشگاه</span>
              </button>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.cycleAudioMode()}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-white/15 text-xs font-medium text-zinc-200 hover:text-white hover:border-white/30 transition-colors cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: 'rgba(10, 12, 18, 0.84)' }}
                aria-label="تغییر صدا"
              >
                {snap.audioMode !== 'mute' ? (
                  <Volume2 className="w-4 h-4 text-cyan-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-zinc-500" />
                )}
                <span className="hidden sm:inline">{AUDIO_MODE_LABELS[snap.audioMode]}</span>
              </button>

              {!isInstalled && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-cyan-400/35 text-xs font-bold text-cyan-300 hover:text-white hover:border-cyan-300/60 transition-colors cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: 'rgba(8, 20, 30, 0.86)' }}
                >
                  <Download className="w-4 h-4" />
                  <span className="hidden sm:inline">{isIOS ? 'نصب' : 'نصب روی گوشی'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Dramatic Bottom-Anchored Launch Deck */}
          <div className="w-full px-4 sm:px-8 pt-20 pb-5 sm:pb-7 bg-gradient-to-t from-black/92 via-black/58 to-transparent">
            <div className="max-w-3xl mx-auto flex flex-col items-center text-center pointer-events-auto">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-400 tracking-wide">
                <Flame className="w-3.5 h-3.5" />
                <span>{currentArena.name}</span>
              </div>

              <h1
                className="mt-1.5 text-4xl sm:text-5xl md:text-6xl font-black text-white tracking-tight leading-tight"
                style={{ textShadow: '0 6px 28px rgba(0, 0, 0, 0.75)' }}
              >
                آرنا توپ‌های آتشین
              </h1>

              {/* Compact Inline Match Settings */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                {/* Mode */}
                <div
                  className="inline-flex items-center p-1 rounded-xl border border-white/15"
                  style={{ backgroundColor: 'rgba(10, 12, 20, 0.88)' }}
                >
                  <button
                    type="button"
                    onClick={() => engineRef.current?.setMode('1p')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                      snap.mode === '1p' ? 'bg-cyan-400 text-zinc-950' : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>تک‌نفره</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.setMode('2p')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                      snap.mode === '2p' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>دونفره</span>
                  </button>
                </div>

                {/* Difficulty (1P only) */}
                {snap.mode === '1p' && (
                  <div
                    className="inline-flex items-center p-1 rounded-xl border border-white/15"
                    style={{ backgroundColor: 'rgba(10, 12, 20, 0.88)' }}
                  >
                    {DIFFICULTY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => engineRef.current?.setDifficulty(opt.id)}
                        className={`px-3 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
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

                {/* Target Score */}
                <div
                  className="inline-flex items-center gap-1 p-1 rounded-xl border border-white/15"
                  style={{ backgroundColor: 'rgba(10, 12, 20, 0.88)' }}
                  title="تعداد گل برای برد"
                >
                  {[3, 5, 7].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => engineRef.current?.setTargetScore(n)}
                      className={`w-9 py-2 text-xs font-extrabold tabular-nums rounded-lg transition-colors cursor-pointer ${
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
              </div>

              {/* Primary CTA */}
              <button
                type="button"
                onClick={() => engineRef.current?.startMatch()}
                className="mt-5 w-full sm:w-auto sm:min-w-[260px] inline-flex items-center justify-center gap-2.5 py-3.5 px-10 rounded-2xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-lg font-black transition-transform active:scale-[0.97] cursor-pointer shadow-2xl shadow-amber-500/25"
              >
                <Play className="w-5 h-5 fill-zinc-950" />
                <span>شروع بازی</span>
              </button>

              {/* Quiet Single-Line Creator Credit */}
              <button
                type="button"
                onClick={() => setShowCredits(true)}
                className="mt-4 inline-flex items-center gap-2 text-[11px] text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
              >
                <span>سازنده: {CREATOR_INFO.name}</span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span dir="ltr" className="text-amber-300/90">
                  {CREATOR_INFO.email}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHOP MODAL (Arenas, Humanoid Skins, Energy Balls) */}
      {showShop && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/72"
          onClick={() => setShowShop(false)}
        >
          <div
            className="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-white/15 shadow-2xl overflow-hidden"
            style={{ backgroundColor: 'rgba(12, 14, 22, 0.98)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Shop Header */}
            <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-5 h-5 text-amber-400" />
                <h2 className="text-lg font-extrabold text-white">فروشگاه استادیوم</h2>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-xs font-bold text-amber-300">
                  <Coins className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{snap.stats.coins}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowShop(false)}
                  aria-label="بستن"
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Shop Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-2 mx-6 mt-4 rounded-xl bg-black/50 border border-white/10">
              {[
                { id: 'arenas' as ShopTab, label: 'زمین‌های بازی' },
                { id: 'skins' as ShopTab, label: 'قهرمان‌ها' },
                { id: 'balls' as ShopTab, label: 'توپ‌های انرژی' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setShopTab(tab.id)}
                  className={`py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    shopTab === tab.id ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {shopFeedback && (
              <div className="mx-6 mt-3 px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-400/40 text-xs font-semibold text-rose-200 text-center">
                {shopFeedback}
              </div>
            )}

            {/* Shop Grid */}
            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
              {shopTab === 'arenas' &&
                SHOP_ARENAS.map((item) => {
                  const owned = snap.stats.unlockedArenas.includes(item.id);
                  const equipped = snap.stats.equippedArena === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`p-4 rounded-xl border transition-colors flex flex-col gap-3 ${
                        equipped ? 'border-amber-400 bg-amber-400/10' : 'border-white/10 bg-white/5'
                      }`}
                    >
                      <div className="h-20 rounded-lg border border-white/10" style={{ background: item.swatch }} />
                      <div>
                        <h3 className="text-sm font-bold text-white">{item.name}</h3>
                        <p className="text-[11px] text-zinc-400 mt-0.5">{item.subtitle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const ok = engineRef.current?.buyOrEquipArena(item.id);
                          if (!ok) showNotice('سکه کافی نیست! چند گل بزن تا باز شود.');
                        }}
                        className={`mt-auto w-full py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                          equipped
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                            : owned
                              ? 'bg-white/15 text-white hover:bg-white/25'
                              : snap.stats.coins >= item.price
                                ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
                                : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>در حال استفاده</span>
                          </>
                        ) : owned ? (
                          <span>انتخاب این زمین</span>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span className="tabular-nums">خرید · {item.price} سکه</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}

              {shopTab === 'skins' &&
                SHOP_SKINS.map((item) => {
                  const owned = snap.stats.unlockedSkins.includes(item.id);
                  const equipped = snap.stats.equippedSkin === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`p-4 rounded-xl border transition-colors flex flex-col gap-3 ${
                        equipped ? 'border-cyan-400 bg-cyan-400/10' : 'border-white/10 bg-white/5'
                      }`}
                    >
                      <div className="h-20 rounded-lg border border-white/10" style={{ background: item.swatch }} />
                      <div>
                        <h3 className="text-sm font-bold text-white">{item.name}</h3>
                        <p className="text-[11px] text-zinc-400 mt-0.5">{item.subtitle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const ok = engineRef.current?.buyOrEquipSkin(item.id);
                          if (!ok) showNotice('سکه کافی نیست! مسابقه بده تا سکه بگیری.');
                        }}
                        className={`mt-auto w-full py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                          equipped
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                            : owned
                              ? 'bg-white/15 text-white hover:bg-white/25'
                              : snap.stats.coins >= item.price
                                ? 'bg-cyan-400 text-zinc-950 hover:bg-cyan-300'
                                : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>انتخاب شده</span>
                          </>
                        ) : owned ? (
                          <span>پوشیدن لباس</span>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span className="tabular-nums">خرید · {item.price} سکه</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}

              {shopTab === 'balls' &&
                SHOP_BALLS.map((item) => {
                  const owned = snap.stats.unlockedBalls.includes(item.id);
                  const equipped = snap.stats.equippedBall === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`p-4 rounded-xl border transition-colors flex flex-col gap-3 ${
                        equipped ? 'border-amber-400 bg-amber-400/10' : 'border-white/10 bg-white/5'
                      }`}
                    >
                      <div className="h-20 rounded-lg bg-zinc-950/80 border border-white/10 flex items-center justify-center">
                        <div className="w-12 h-12 rounded-full shadow-lg" style={{ background: item.swatch }} />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-white">{item.name}</h3>
                        <p className="text-[11px] text-zinc-400 mt-0.5">{item.subtitle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const ok = engineRef.current?.buyOrEquipBall(item.id);
                          if (!ok) showNotice('سکه کافی نیست! برای سکه بیشتر مسابقه بده.');
                        }}
                        className={`mt-auto w-full py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                          equipped
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                            : owned
                              ? 'bg-white/15 text-white hover:bg-white/25'
                              : snap.stats.coins >= item.price
                                ? 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
                                : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>توپ فعال</span>
                          </>
                        ) : owned ? (
                          <span>انتخاب این توپ</span>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span className="tabular-nums">خرید · {item.price} سکه</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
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
              نتیجه تا اینجا: {snap.p1Score} - {snap.p2Score}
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

      {/* Game Over / Victory */}
      {snap.phase === 'gameover' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/62">
          <div
            className="animate-goal-pop w-full max-w-sm rounded-2xl border border-white/15 p-7 text-center shadow-2xl"
            style={{ backgroundColor: 'rgba(13, 15, 24, 0.96)' }}
          >
            <Trophy
              className={`w-11 h-11 mx-auto mb-3 ${
                snap.winner === 'p1' ? 'text-amber-400' : 'text-zinc-400'
              }`}
            />
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              {snap.mode === '2p'
                ? snap.winner === 'p1' ? 'بازیکن ۱ قهرمان شد!' : 'بازیکن ۲ قهرمان شد!'
                : snap.winner === 'p1' ? 'بردی! دمت گرم!' : 'باختی، یه دست دیگه بزن!'}
            </h2>

            <div className="mt-4 flex items-center justify-center gap-6 py-3 rounded-xl bg-black/45 border border-white/10">
              <div>
                <div className="text-[11px] text-cyan-300">{snap.mode === '2p' ? 'بازیکن ۱' : 'تو'}</div>
                <div className="text-3xl font-extrabold text-white tabular-nums">{snap.p1Score}</div>
              </div>
              <span className="text-xl text-zinc-600">-</span>
              <div>
                <div className="text-[11px] text-amber-300">{snap.mode === '2p' ? 'بازیکن ۲' : 'رقیب'}</div>
                <div className="text-3xl font-extrabold text-white tabular-nums">{snap.p2Score}</div>
              </div>
            </div>

            <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/35 text-xs font-bold text-amber-300">
              <Coins className="w-3.5 h-3.5" />
              <span className="tabular-nums">+{snap.lastMatchCoins} سکه جایزه</span>
            </div>

            <div className="mt-3 flex items-center justify-center gap-4 text-xs text-zinc-400">
              <span className="tabular-nums">تندترین شوت: {snap.matchFastestKmh} km/h</span>
              {snap.mode === '1p' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">پیاپی: {snap.stats.streak}</span>
                </>
              )}
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.startMatch()}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-extrabold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>انتقام / بازی دوباره</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.returnToMenu();
                  setShowShop(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-amber-300 text-sm font-bold cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>رفتن به فروشگاه</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl border border-white/15 hover:border-white/30 text-zinc-300 text-xs font-medium cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                <span>منوی اصلی</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Install on Phone Guidance Modal */}
      {showInstallHelp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/72"
          onClick={() => setShowInstallHelp(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl border border-white/15 p-6 shadow-2xl text-right"
            style={{ backgroundColor: 'rgba(13, 15, 24, 0.98)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowInstallHelp(false)}
              aria-label="بستن"
              className="absolute top-3.5 left-3.5 w-8 h-8 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-lg font-extrabold text-white">نصب روی گوشی</h3>
            <p className="mt-2 text-xs leading-6 text-zinc-300">
              بازی آفلاین آماده نصب است. هم می‌توانی همین الان به‌صورت اپلیکیشن نصب کنی، هم با انتقال به GitHub فایل APK بسازی:
            </p>
            <div className="mt-4 space-y-2.5 text-xs text-zinc-300 bg-black/45 p-3.5 rounded-xl border border-white/10">
              <p><strong className="text-cyan-300">اندروید (Chrome):</strong> منوی سه‌نقطه → <strong>Add to Home screen</strong></p>
              <p><strong className="text-amber-300">آیفون (Safari):</strong> دکمه <strong>Share</strong> → <strong>Add to Home Screen</strong></p>
              <p><strong className="text-emerald-300">فایل APK با GitHub:</strong> از دکمه GitHub پروژه را ذخیره کن و از تب <strong>Actions</strong> فایل آماده را دانلود کن.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowInstallHelp(false)}
              className="mt-4 w-full py-2.5 rounded-xl bg-amber-400 text-zinc-950 text-sm font-bold cursor-pointer"
            >
              بستن
            </button>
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
            <p className="mt-1 text-xs text-zinc-400">آرنا توپ‌های آتشین — نسخه ۲ استادیوم</p>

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
    </div>
  );
}
