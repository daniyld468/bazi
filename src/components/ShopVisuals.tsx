import React from 'react';
import { ArenaId, BallSkinId, GoalFxId, SHOP_BALLS, SHOP_GOAL_FX, SHOP_TRAILS, TrailId } from '../game/types';

export const ArenaArt: React.FC<{ arenaId: ArenaId; className?: string }> = ({ arenaId, className = 'w-full h-full' }) => {
  if (arenaId === 'desert') {
    return (
      <svg viewBox="0 0 220 110" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="yazd-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#121830" />
            <stop offset="52%" stopColor="#6a3030" />
            <stop offset="100%" stopColor="#f09a3e" />
          </linearGradient>
          <radialGradient id="yazd-sun" cx="50%" cy="62%" r="36%">
            <stop offset="0%" stopColor="#fff4c4" />
            <stop offset="45%" stopColor="#f59e0b" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="220" height="110" fill="url(#yazd-sky)" />
        <circle cx="110" cy="64" r="46" fill="url(#yazd-sun)" />
        <circle cx="110" cy="64" r="18" fill="#fef3c7" opacity="0.9" />
        {/* Dunes */}
        <path d="M0 78 Q55 58 115 74 T220 68 L220 110 L0 110 Z" fill="#8b4f2b" />
        <path d="M0 88 Q70 72 145 86 T220 82 L220 110 L0 110 Z" fill="#633318" />
        {/* Left & Right Yazd Badgirs (Wind-catchers) */}
        <g fill="#4c2614" stroke="#f5c06f" strokeWidth="0.9" strokeOpacity="0.55">
          <rect x="24" y="28" width="18" height="58" rx="1" />
          <line x1="29" y1="30" x2="29" y2="48" />
          <line x1="33" y1="30" x2="33" y2="48" />
          <line x1="37" y1="30" x2="37" y2="48" />
          <rect x="176" y="34" width="16" height="54" rx="1" />
          <line x1="181" y1="36" x2="181" y2="52" />
          <line x1="187" y1="36" x2="187" y2="52" />
        </g>
        {/* Glowing turquoise pitch arc */}
        <ellipse cx="110" cy="100" rx="68" ry="14" fill="#0d4f63" stroke="#2dd4bf" strokeWidth="1.4" opacity="0.95" />
        <ellipse cx="110" cy="100" rx="22" ry="5" fill="none" stroke="#facc15" strokeWidth="1" opacity="0.85" />
        {/* Stars */}
        <circle cx="48" cy="18" r="1.2" fill="#fef3c7" opacity="0.8" />
        <circle cx="152" cy="14" r="1" fill="#fef3c7" opacity="0.7" />
        <circle cx="88" cy="22" r="0.9" fill="#fff" opacity="0.6" />
      </svg>
    );
  }
  if (arenaId === 'arctic') {
    return (
      <svg viewBox="0 0 220 110" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="isf-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#040b24" />
            <stop offset="60%" stopColor="#0a335c" />
            <stop offset="100%" stopColor="#14b8a6" />
          </linearGradient>
          <radialGradient id="isf-glow" cx="50%" cy="48%" r="40%">
            <stop offset="0%" stopColor="#5eead4" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="220" height="110" fill="url(#isf-sky)" />
        <circle cx="110" cy="54" r="65" fill="url(#isf-glow)" />
        {/* Minarets */}
        <rect x="44" y="20" width="9" height="68" fill="#0d3b66" stroke="#5eead4" strokeWidth="0.9" />
        <rect x="167" y="20" width="9" height="68" fill="#0d3b66" stroke="#5eead4" strokeWidth="0.9" />
        <circle cx="48.5" cy="18" r="4" fill="#fbbf24" />
        <circle cx="171.5" cy="18" r="4" fill="#fbbf24" />
        {/* Isfahan Turquoise Dome */}
        <path d="M68 78 Q68 28 110 20 Q152 28 152 78 Z" fill="#0d9488" stroke="#99f6e4" strokeWidth="1.2" />
        <path d="M90 78 Q92 38 110 22 Q128 38 130 78" fill="none" stroke="#fde68a" strokeWidth="1" opacity="0.65" />
        <path d="M110 12 L110 20" stroke="#facc15" strokeWidth="2" />
        <circle cx="110" cy="12" r="2.5" fill="#facc15" />
        {/* Arched portal */}
        <path d="M94 82 Q94 58 110 54 Q126 58 126 82 Z" fill="#082440" stroke="#fde68a" strokeWidth="1.1" />
        {/* Reflecting turquoise pool */}
        <rect x="0" y="80" width="220" height="30" fill="#082e46" />
        <ellipse cx="110" cy="94" rx="70" ry="8" fill="#14b8a6" opacity="0.32" />
        <ellipse cx="110" cy="94" rx="34" ry="4" fill="#5eead4" opacity="0.4" />
      </svg>
    );
  }
  if (arenaId === 'tokyo') {
    return (
      <svg viewBox="0 0 220 110" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="teh-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#04081a" />
            <stop offset="65%" stopColor="#12214a" />
            <stop offset="100%" stopColor="#0e7490" />
          </linearGradient>
        </defs>
        <rect width="220" height="110" fill="url(#teh-sky)" />
        {/* Horizon beams */}
        <polygon points="0,110 110,48 220,110" fill="#06b6d4" opacity="0.09" />
        {/* Skyline silhouettes */}
        <g fill="#0c152e">
          <rect x="6" y="54" width="18" height="44" />
          <rect x="28" y="42" width="14" height="56" />
          <rect x="174" y="38" width="16" height="60" />
          <rect x="194" y="52" width="20" height="46" />
        </g>
        {/* City window lights */}
        <g fill="#fbbf24" opacity="0.75">
          <rect x="12" y="60" width="3" height="2" />
          <rect x="33" y="50" width="3" height="2" />
          <rect x="180" y="46" width="3" height="2" />
          <rect x="200" y="60" width="3" height="2" />
        </g>
        {/* Iconic Azadi-inspired flared arch */}
        <path
          d="M66 94 L82 32 L138 32 L154 94 L132 94 Q122 58 110 56 Q98 58 88 94 Z"
          fill="#e2e8f0"
          stroke="#22d3ee"
          strokeWidth="1.2"
        />
        <rect x="97" y="18" width="26" height="18" rx="1" fill="#f1f5f9" stroke="#fbbf24" strokeWidth="1" />
        <rect x="104" y="21" width="12" height="10" fill="#0ea5e9" opacity="0.65" />
        {/* Golden road / pitch deck */}
        <rect x="0" y="90" width="220" height="20" fill="#0b152a" />
        <line x1="20" y1="98" x2="200" y2="98" stroke="#f59e0b" strokeWidth="1.6" strokeDasharray="8 6" opacity="0.85" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 220 110" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="par-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#120604" />
          <stop offset="55%" stopColor="#4c180a" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
        <radialGradient id="par-fire" cx="50%" cy="62%" r="36%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="45%" stopColor="#f97316" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#ea580c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="220" height="110" fill="url(#par-sky)" />
      {/* Persepolis fluted columns */}
      <g fill="#2b1912" stroke="#f59e0b" strokeWidth="0.7" strokeOpacity="0.45">
        <rect x="20" y="22" width="14" height="72" />
        <rect x="48" y="30" width="12" height="64" />
        <rect x="160" y="30" width="12" height="64" />
        <rect x="186" y="22" width="14" height="72" />
      </g>
      {/* Blazing central fire altar */}
      <circle cx="110" cy="60" r="42" fill="url(#par-fire)" />
      <path d="M92 92 L100 68 L120 68 L128 92 Z" fill="#2a1610" stroke="#fbbf24" strokeWidth="1.2" />
      <path d="M98 68 Q104 42 110 34 Q116 42 122 68 Z" fill="#f97316" />
      <path d="M103 68 Q107 48 110 42 Q113 48 117 68 Z" fill="#fef08a" />
      {/* Stone terrace */}
      <rect x="0" y="88" width="220" height="22" fill="#1b0e0a" />
      <ellipse cx="110" cy="96" rx="74" ry="8" fill="#ea580c" opacity="0.28" />
      {/* Embers */}
      <circle cx="78" cy="36" r="1.6" fill="#fef08a" />
      <circle cx="144" cy="28" r="1.4" fill="#fb923c" />
      <circle cx="132" cy="48" r="1.2" fill="#fef08a" />
    </svg>
  );
};

export const BallArt: React.FC<{ ballId: BallSkinId | string; size?: number; className?: string }> = ({
  ballId,
  size = 64,
  className = '',
}) => {
  const ball = SHOP_BALLS.find((b) => b.id === ballId) ?? SHOP_BALLS[0];
  const uid = `ball-${ball.id}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      style={{ overflow: 'visible' }}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${uid}-aura`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={ball.coreStops[1]} stopOpacity="0.95" />
          <stop offset="52%" stopColor={ball.coreStops[2]} stopOpacity="0.48" />
          <stop offset="100%" stopColor={ball.coreStops[2]} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-core`} cx="36%" cy="32%" r="65%">
          <stop offset="0%" stopColor={ball.coreStops[0]} />
          <stop offset="38%" stopColor={ball.coreStops[1]} />
          <stop offset="82%" stopColor={ball.coreStops[2]} />
          <stop offset="100%" stopColor="#090a12" />
        </radialGradient>
      </defs>
      {/* Floor colored light pool */}
      <ellipse cx="50" cy="88" rx="34" ry="8" fill={ball.coreStops[1]} opacity="0.42" />
      {/* Outer luminous aura */}
      <circle cx="50" cy="48" r="46" fill={`url(#${uid}-aura)`} />
      {/* Back orbit ring */}
      <ellipse
        cx="50"
        cy="48"
        rx="41"
        ry="13"
        fill="none"
        stroke={ball.coreStops[3]}
        strokeWidth="2.4"
        opacity="0.55"
        transform="rotate(-22 50 48)"
      />
      {/* Main 3D sphere */}
      <circle cx="50" cy="48" r="28" fill={`url(#${uid}-core)`} />
      {/* Persian 8-point Shamsa lattice inside orb */}
      <g opacity="0.42" stroke={ball.coreStops[0]} strokeWidth="1.2" fill="none">
        <rect x="37" y="35" width="26" height="26" transform="rotate(0 50 48)" />
        <rect x="37" y="35" width="26" height="26" transform="rotate(45 50 48)" />
        <circle cx="50" cy="48" r="10" />
      </g>
      {/* Specular glossy highlight */}
      <ellipse cx="40" cy="36" rx="9" ry="5.5" fill="#ffffff" opacity="0.52" transform="rotate(-28 40 36)" />
      {/* Front orbit ring */}
      <path
        d="M 11 56 A 41 13 -22 0 0 89 40"
        fill="none"
        stroke={ball.coreStops[0]}
        strokeWidth="2.8"
        strokeLinecap="round"
        opacity="0.92"
      />
      {/* Bright spark nodes */}
      <circle cx="84" cy="36" r="2.8" fill="#ffffff" />
      <circle cx="16" cy="60" r="2.2" fill={ball.coreStops[0]} />
    </svg>
  );
};

export const TrailArt: React.FC<{ trailId: TrailId | string; className?: string }> = ({
  trailId,
  className = 'w-full h-12',
}) => {
  const tr = SHOP_TRAILS.find((t) => t.id === trailId) ?? SHOP_TRAILS[0];
  const hexA = `#${tr.normalHex.toString(16).padStart(6, '0')}`;
  const hexB = `#${tr.fireHex.toString(16).padStart(6, '0')}`;
  const uid = `trail-${tr.id}`;
  return (
    <svg viewBox="0 0 180 56" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-grad`} x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor={hexA} stopOpacity="0" />
          <stop offset="55%" stopColor={hexA} stopOpacity="0.8" />
          <stop offset="100%" stopColor={hexB} stopOpacity="1" />
        </linearGradient>
      </defs>
      <path d="M 8 42 Q 70 14 148 28 L 148 36 Q 72 28 8 44 Z" fill={`url(#${uid}-grad)`} opacity="0.55" />
      <path d="M 22 39 Q 84 18 148 27" fill="none" stroke={`url(#${uid}-grad)`} strokeWidth="6" strokeLinecap="round" />
      <path d="M 48 34 Q 96 20 148 27" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
      <circle cx="150" cy="27" r="10" fill={hexB} opacity="0.45" />
      <circle cx="150" cy="27" r="6" fill="#fffdf0" />
      <circle cx="102" cy="18" r="2" fill={hexB} opacity="0.9" />
      <circle cx="76" cy="34" r="1.6" fill={hexA} opacity="0.8" />
    </svg>
  );
};

export const GoalFxArt: React.FC<{ fxId: GoalFxId | string; className?: string }> = ({
  fxId,
  className = 'w-full h-14',
}) => {
  const fx = SHOP_GOAL_FX.find((g) => g.id === fxId) ?? SHOP_GOAL_FX[0];
  const c0 = `#${fx.colors[0].toString(16).padStart(6, '0')}`;
  const c1 = `#${fx.colors[1].toString(16).padStart(6, '0')}`;
  const c2 = `#${fx.colors[2].toString(16).padStart(6, '0')}`;
  const uid = `fx-${fx.id}`;
  return (
    <svg viewBox="0 0 180 68" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`${uid}-burst`} cx="50%" cy="52%" r="48%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="35%" stopColor={c1} stopOpacity="0.7" />
          <stop offset="72%" stopColor={c0} stopOpacity="0.28" />
          <stop offset="100%" stopColor={c2} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="90" cy="35" rx="68" ry="30" fill={`url(#${uid}-burst)`} />
      <ellipse cx="90" cy="35" rx="44" ry="18" fill="none" stroke={c0} strokeWidth="2" opacity="0.7" />
      <ellipse cx="90" cy="35" rx="28" ry="11" fill="none" stroke={c1} strokeWidth="1.6" opacity="0.85" />
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const x1 = 90 + Math.cos(rad) * 10;
        const y1 = 35 + Math.sin(rad) * 6;
        const x2 = 90 + Math.cos(rad) * (deg % 60 === 0 ? 48 : 34);
        const y2 = 35 + Math.sin(rad) * (deg % 60 === 0 ? 26 : 19);
        return (
          <line
            key={deg}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={deg % 60 === 0 ? c1 : c2}
            strokeWidth={deg % 60 === 0 ? '2.4' : '1.4'}
            strokeLinecap="round"
            opacity="0.9"
          />
        );
      })}
      <circle cx="90" cy="35" r="7" fill="#fffdf5" />
    </svg>
  );
};
