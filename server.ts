import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';
const API_ONLY = process.env.API_ONLY === '1' || process.env.API_ONLY === 'true';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json');
const ALLOWED_CORS_ORIGINS = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_LEADERBOARD_ENTRIES = 500;
const VALID_SKINS = new Set(['striker', 'samurai', 'valkyrie', 'titan']);

interface LeaderboardEntry {
  playerId: string;
  tokenHash: string;
  name: string;
  mmr: number;
  wins: number;
  bestSurvival: number;
  fastestShotKmh: number;
  level: number;
  skin: string;
  updatedAt: number;
}

type LeaderboardSort = 'mmr' | 'wins' | 'survival' | 'speed';

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function sanitizePlayerName(raw: unknown): string {
  const cleaned = String(raw || '')
    .replace(/[\u0000-\u001f\u007f<>'"`\\]/g, '')
    .trim()
    .slice(0, 18);
  return cleaned || 'قهرمان آرنا';
}

function sanitizeRoomName(raw: unknown, fallbackHost: string): string {
  const cleaned = String(raw || '')
    .replace(/[\u0000-\u001f\u007f<>'"`\\]/g, '')
    .trim()
    .slice(0, 22);
  return cleaned || `اتاق ${fallbackHost}`;
}

function clampInt(raw: unknown, min: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function loadLeaderboard(): LeaderboardEntry[] {
  try {
    if (!fs.existsSync(LEADERBOARD_FILE)) return [];
    const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e) => e && typeof e.playerId === 'string' && typeof e.name === 'string')
      .slice(0, MAX_LEADERBOARD_ENTRIES);
  } catch {
    return [];
  }
}

let leaderboard: LeaderboardEntry[] = loadLeaderboard();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSaveLeaderboard(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${LEADERBOARD_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(leaderboard, null, 2), 'utf8');
      fs.renameSync(tmp, LEADERBOARD_FILE);
    } catch {
      // Ignore write failures in read-only environments
    }
  }, 400);
}

const submitHits = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(ip: string, maxPerMin = 24): boolean {
  const now = Date.now();
  const rec = submitHits.get(ip);
  if (!rec || now > rec.resetAt) {
    submitHits.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (rec.count >= maxPerMin) return false;
  rec.count++;
  return true;
}

function getLeagueName(mmr: number): string {
  if (mmr >= 2200) return 'اسطوره';
  if (mmr >= 1800) return 'مستر';
  if (mmr >= 1450) return 'الماس';
  if (mmr >= 1150) return 'طلا';
  if (mmr >= 850) return 'نقره';
  return 'برنز';
}

function publicEntry(e: LeaderboardEntry, rank: number) {
  return {
    rank,
    playerId: e.playerId,
    name: e.name,
    mmr: e.mmr,
    league: getLeagueName(e.mmr),
    wins: e.wins,
    bestSurvival: e.bestSurvival,
    fastestShotKmh: e.fastestShotKmh,
    level: e.level,
    skin: e.skin,
    updatedAt: e.updatedAt,
  };
}

function sortLeaderboard(sort: LeaderboardSort): LeaderboardEntry[] {
  const copy = [...leaderboard];
  if (sort === 'wins') copy.sort((a, b) => b.wins - a.wins || b.mmr - a.mmr);
  else if (sort === 'survival') copy.sort((a, b) => b.bestSurvival - a.bestSurvival || b.wins - a.wins);
  else if (sort === 'speed') copy.sort((a, b) => b.fastestShotKmh - a.fastestShotKmh || b.mmr - a.mmr);
  else copy.sort((a, b) => b.mmr - a.mmr || b.wins - a.wins);
  return copy;
}

// Shared arena constants (must stay synchronized with src/game/types.ts)
const ARENA = {
  HALF_W: 7,
  HALF_L: 12,
  GOAL_HALF_W: 2.5,
  GOAL_DEPTH: 1.9,
  BALL_RADIUS: 0.52,
  PADDLE_RADIUS: 0.94,
  PADDLE_MEGA_RADIUS: 1.34,
  CENTER_GAP: 0.15,
  CORNER_BEVEL: 1.35,
  BASE_BALL_SPEED: 16.5,
  MAX_BALL_SPEED: 39.0,
  FIRE_SHOT_SPEED: 37.0,
  DASH_COOLDOWN: 2.8,
  DASH_DURATION: 0.19,
  MEGA_DURATION: 7.0,
  ICE_DURATION: 3.2,
  SLOWMO_DURATION: 4.0,
  CURVE_DURATION: 6.5,
  MATCH_SECONDS: 90,
};

type Role = 'p1' | 'p2';
type PowerUpType = 'fire' | 'ice' | 'mega' | 'multiball' | 'lightning' | 'wall' | 'slowmo' | 'curve';

interface PlayerProfile {
  name: string;
  skin: string;
  ball: string;
  trail: string;
  goalFx: string;
}

interface NetStriker {
  x: number;
  z: number;
  vx: number;
  vz: number;
  targetX: number;
  targetZ: number;
  radius: number;
  dashTimer: number;
  dashCooldown: number;
  dashDx: number;
  dashDz: number;
  frozenTimer: number;
  megaTimer: number;
  wallTimer: number;
  speedTimer: number;
  curveTimer: number;
  superCharge: number;
  superActive: boolean;
  fireReady: boolean;
  hitFlash: number;
  swingTimer: number;
}

interface NetBall {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  spin: number;
  fire: boolean;
  lastHitter: Role | null;
  stuckTimer: number;
}

interface NetPowerUp {
  id: number;
  type: PowerUpType;
  x: number;
  z: number;
  age: number;
}

interface RoomPlayer {
  ws: WebSocket;
  role: Role;
  profile: PlayerProfile;
  connected: boolean;
  rematchReady: boolean;
}

interface Room {
  code: string;
  arenaId: string;
  targetScore: number;
  isPublic: boolean;
  roomName: string;
  phase: 'lobby' | 'countdown' | 'playing' | 'goal' | 'gameover';
  players: { p1?: RoomPlayer; p2?: RoomPlayer };
  p1: NetStriker;
  p2: NetStriker;
  balls: NetBall[];
  nextBallId: number;
  powerUps: NetPowerUp[];
  nextPowerUpId: number;
  powerUpSpawnTimer: number;
  p1Score: number;
  p2Score: number;
  timeRemaining: number;
  isOvertime: boolean;
  countdownTimer: number;
  goalPauseTimer: number;
  goalLocked: boolean;
  lastScorer: Role | null;
  winner: Role | 'draw' | null;
  rallyCount: number;
  slowMoTimer: number;
  lastEventId: number;
  pendingEvents: Array<Record<string, unknown>>;
  createdAt: number;
  tickAccum: number;
  broadcastAccum: number;
}

const rooms = new Map<string, Room>();
const allClients = new Set<WebSocket>();
const socketMeta = new WeakMap<WebSocket, { roomCode: string; role: Role }>();

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateRoomCode(): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let c = '';
    for (let i = 0; i < 4; i++) {
      c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(c)) return c;
  }
  return String(Math.floor(1000 + Math.random() * 9000));
}

function makeStriker(role: Role): NetStriker {
  const z = role === 'p1' ? ARENA.HALF_L - 2.6 : -(ARENA.HALF_L - 2.6);
  return {
    x: 0,
    z,
    vx: 0,
    vz: 0,
    targetX: 0,
    targetZ: z,
    radius: ARENA.PADDLE_RADIUS,
    dashTimer: 0,
    dashCooldown: 0,
    dashDx: 0,
    dashDz: role === 'p1' ? -1 : 1,
    frozenTimer: 0,
    megaTimer: 0,
    wallTimer: 0,
    speedTimer: 0,
    curveTimer: 0,
    superCharge: 0,
    superActive: false,
    fireReady: false,
    hitFlash: 0,
    swingTimer: 0,
  };
}

function resetPositions(room: Room): void {
  const p1z = ARENA.HALF_L - 2.6;
  const p2z = -(ARENA.HALF_L - 2.6);
  Object.assign(room.p1, {
    x: 0, z: p1z, vx: 0, vz: 0, targetX: 0, targetZ: p1z,
    dashTimer: 0, frozenTimer: 0, swingTimer: 0,
  });
  Object.assign(room.p2, {
    x: 0, z: p2z, vx: 0, vz: 0, targetX: 0, targetZ: p2z,
    dashTimer: 0, frozenTimer: 0, swingTimer: 0,
  });
}

function spawnBall(room: Room, serveToward: Role): void {
  const angle = (Math.random() - 0.5) * 0.65;
  const spd = ARENA.BASE_BALL_SPEED;
  const dirZ = serveToward === 'p1' ? 1 : -1;
  room.balls = [{
    id: room.nextBallId++,
    x: 0,
    z: 0,
    vx: Math.sin(angle) * spd,
    vz: Math.cos(angle) * spd * dirZ,
    spin: 0,
    fire: false,
    lastHitter: null,
    stuckTimer: 0,
  }];
}

function createRoom(
  arenaId: string,
  targetScore: number,
  isPublic = true,
  roomName = '',
): Room {
  const code = generateRoomCode();
  const room: Room = {
    code,
    arenaId: arenaId || 'desert',
    targetScore: [3, 5, 7].includes(targetScore) ? targetScore : 5,
    isPublic: Boolean(isPublic),
    roomName,
    phase: 'lobby',
    players: {},
    p1: makeStriker('p1'),
    p2: makeStriker('p2'),
    balls: [],
    nextBallId: 1,
    powerUps: [],
    nextPowerUpId: 1,
    powerUpSpawnTimer: 5.5,
    p1Score: 0,
    p2Score: 0,
    timeRemaining: ARENA.MATCH_SECONDS,
    isOvertime: false,
    countdownTimer: 3,
    goalPauseTimer: 0,
    goalLocked: false,
    lastScorer: null,
    winner: null,
    rallyCount: 0,
    slowMoTimer: 0,
    lastEventId: 1,
    pendingEvents: [],
    createdAt: Date.now(),
    tickAccum: 0,
    broadcastAccum: 0,
  };
  rooms.set(code, room);
  return room;
}

function sendJson(ws: WebSocket | undefined, payload: Record<string, unknown>): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore dead socket write
  }
}

function broadcastRoom(room: Room, payload: Record<string, unknown>): void {
  sendJson(room.players.p1?.ws, payload);
  sendJson(room.players.p2?.ws, payload);
}

function countOnlinePlayers(): number {
  let seated = 0;
  for (const r of rooms.values()) {
    if (r.players.p1?.connected) seated++;
    if (r.players.p2?.connected) seated++;
  }
  return Math.max(seated, allClients.size);
}

function getOpenPublicRooms() {
  return [...rooms.values()]
    .filter((r) => r.isPublic && r.phase === 'lobby' && r.players.p1?.connected && !r.players.p2?.connected)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 24)
    .map((r) => ({
      code: r.code,
      hostName: sanitizePlayerName(r.players.p1?.profile.name ?? 'بازیکن'),
      hostSkin: VALID_SKINS.has(String(r.players.p1?.profile.skin)) ? String(r.players.p1?.profile.skin) : 'striker',
      roomName: r.roomName || sanitizeRoomName('', sanitizePlayerName(r.players.p1?.profile.name ?? 'بازیکن')),
      arenaId: r.arenaId,
      targetScore: r.targetScore,
      isPublic: true,
      createdAt: r.createdAt,
    }));
}

function broadcastRoomsList(): void {
  const payload = {
    type: 'rooms:list',
    open: getOpenPublicRooms(),
    onlinePlayers: countOnlinePlayers(),
  };
  for (const client of allClients) {
    sendJson(client, payload);
  }
}

function detachSocketFromRoom(ws: WebSocket, notifyPeer: boolean): void {
  const meta = socketMeta.get(ws);
  if (!meta) return;
  socketMeta.delete(ws);
  const room = rooms.get(meta.roomCode);
  if (!room) return;
  const pl = room.players[meta.role];
  if (pl && pl.ws === ws) {
    pl.connected = false;
    if (room.phase !== 'lobby') room.phase = 'lobby';
    if (notifyPeer) {
      broadcastRoom(room, {
        type: 'room:peer-left',
        role: meta.role,
        message: meta.role === 'p1' ? 'میزبان از اتاق خارج شد.' : 'حریف از اتاق خارج شد.',
      });
    }
  }
  if (!room.players.p1?.connected && !room.players.p2?.connected) {
    rooms.delete(room.code);
  }
}

function pushEvent(room: Room, ev: Record<string, unknown>): void {
  room.pendingEvents.push({ ...ev, id: room.lastEventId++ });
  if (room.pendingEvents.length > 20) room.pendingEvents.shift();
}

function startRoomMatch(room: Room): void {
  room.p1Score = 0;
  room.p2Score = 0;
  room.timeRemaining = ARENA.MATCH_SECONDS;
  room.isOvertime = false;
  room.winner = null;
  room.lastScorer = null;
  room.rallyCount = 0;
  room.slowMoTimer = 0;
  room.goalLocked = false;
  room.powerUps = [];
  room.powerUpSpawnTimer = 5.0;
  room.p1 = makeStriker('p1');
  room.p2 = makeStriker('p2');
  if (room.players.p1) room.players.p1.rematchReady = false;
  if (room.players.p2) room.players.p2.rematchReady = false;
  resetPositions(room);
  spawnBall(room, Math.random() > 0.5 ? 'p1' : 'p2');
  room.phase = 'countdown';
  room.countdownTimer = 3.0;
  broadcastRoom(room, { type: 'room:start', arenaId: room.arenaId, targetScore: room.targetScore });
  if (room.isPublic) broadcastRoomsList();
}

function serializeLobby(room: Room): Record<string, unknown> {
  return {
    type: 'room:lobby',
    code: room.code,
    arenaId: room.arenaId,
    targetScore: room.targetScore,
    isPublic: room.isPublic,
    roomName: room.roomName,
    phase: room.phase,
    players: {
      p1: room.players.p1?.connected ? room.players.p1.profile : null,
      p2: room.players.p2?.connected ? room.players.p2.profile : null,
    },
    rematch: {
      p1: !!room.players.p1?.rematchReady,
      p2: !!room.players.p2?.rematchReady,
    },
  };
}

function clampStriker(s: TaggedStriker): void {
  const maxX = ARENA.HALF_W - s.radius;
  const minZ = s.team === 'p1' ? ARENA.CENTER_GAP + s.radius : -(ARENA.HALF_L - s.radius);
  const maxZ = s.team === 'p1' ? ARENA.HALF_L - s.radius : -(ARENA.CENTER_GAP + s.radius);
  if (s.x < -maxX) s.x = -maxX;
  if (s.x > maxX) s.x = maxX;
  if (s.z < minZ) s.z = minZ;
  if (s.z > maxZ) s.z = maxZ;
}

// Track team identity helper on NetStriker
type TaggedStriker = NetStriker & { team: Role };
function getTagged(room: Room): [TaggedStriker, TaggedStriker] {
  const s1 = room.p1 as TaggedStriker;
  const s2 = room.p2 as TaggedStriker;
  s1.team = 'p1';
  s2.team = 'p2';
  return [s1, s2];
}

function triggerStrikerDash(room: Room, role: Role): void {
  const s = role === 'p1' ? room.p1 : room.p2;
  if (room.phase !== 'playing' || s.dashCooldown > 0 || s.frozenTimer > 0) return;
  let dx = s.vx;
  let dz = s.vz;
  const len = Math.hypot(dx, dz);
  if (len < 0.5) {
    const b = room.balls[0];
    if (b) {
      dx = b.x - s.x;
      dz = b.z - s.z;
    } else {
      dx = 0;
      dz = role === 'p1' ? -1 : 1;
    }
  }
  const n = Math.hypot(dx, dz) || 1;
  s.dashDx = dx / n;
  s.dashDz = dz / n;
  s.dashTimer = ARENA.DASH_DURATION;
  s.dashCooldown = ARENA.DASH_COOLDOWN;
  pushEvent(room, { kind: 'dash', team: role, x: s.x, z: s.z });
}

function triggerStrikerSuper(room: Room, role: Role): void {
  const s = role === 'p1' ? room.p1 : room.p2;
  if (room.phase !== 'playing' || s.superCharge < 100 || s.frozenTimer > 0) return;
  s.superCharge = 0;
  s.superActive = true;
  s.fireReady = true;
  pushEvent(room, { kind: 'super', team: role, x: s.x, z: s.z });
}

function resolveBallStriker(room: Room, b: NetBall, s: TaggedStriker): void {
  const dx = b.x - s.x;
  const dz = b.z - s.z;
  const dist = Math.hypot(dx, dz);
  const minDist = ARENA.BALL_RADIUS + s.radius;
  if (dist < minDist && dist > 0.0001) {
    const nx = dx / dist;
    const nz = dz / dist;
    b.x = s.x + nx * (minDist + 0.015);
    b.z = s.z + nz * (minDist + 0.015);

    const relVx = b.vx - s.vx;
    const relVz = b.vz - s.vz;
    const vn = relVx * nx + relVz * nz;
    if (vn < 0) {
      const isFire = s.fireReady || s.dashTimer > 0;
      const spdBefore = Math.hypot(b.vx, b.vz);
      const pSpd = Math.hypot(s.vx, s.vz);
      b.vx = relVx - 2.02 * vn * nx + s.vx * 0.72;
      b.vz = relVz - 2.02 * vn * nz + s.vz * 0.72;

      let outSpd = Math.hypot(b.vx, b.vz);
      const desired = s.superActive
        ? ARENA.MAX_BALL_SPEED + 2
        : isFire
          ? ARENA.FIRE_SHOT_SPEED
          : Math.max(ARENA.BASE_BALL_SPEED + 1.5, spdBefore * 1.04 + pSpd * 0.25);
      if (outSpd < desired) {
        const k = desired / (outSpd || 1);
        b.vx *= k;
        b.vz *= k;
        outSpd = desired;
      }
      const tx = -nz;
      const tz = nx;
      b.spin = Math.max(-9.5, Math.min(9.5, (s.vx * tx + s.vz * tz) * 0.42));

      let hitKind: 'normal' | 'dash' | 'fire' | 'super' = 'normal';
      if (s.superActive) {
        b.fire = true;
        s.superActive = false;
        s.fireReady = false;
        hitKind = 'super';
      } else if (s.fireReady) {
        b.fire = true;
        s.fireReady = false;
        hitKind = 'fire';
      } else if (s.dashTimer > 0) {
        b.fire = true;
        hitKind = 'dash';
      } else if (outSpd < 24) {
        b.fire = false;
      }

      b.lastHitter = s.team;
      s.hitFlash = 1.0;
      s.swingTimer = 0.28;
      room.rallyCount++;
      s.superCharge = Math.min(100, s.superCharge + 18);
      pushEvent(room, {
        kind: 'hit',
        team: s.team,
        hitKind,
        x: b.x,
        z: b.z,
        speedKmh: Math.round(outSpd * 4.4),
      });
    }
  }
}

function handleGoal(room: Room, scorer: Role, b: NetBall): void {
  if (room.goalLocked || room.phase !== 'playing') return;
  room.goalLocked = true;
  if (scorer === 'p1') room.p1Score++;
  else room.p2Score++;
  room.lastScorer = scorer;
  room.phase = 'goal';
  room.goalPauseTimer = 2.0;
  room.slowMoTimer = 0;

  pushEvent(room, {
    kind: 'goal',
    scorer,
    x: b.x,
    z: b.z,
    p1Score: room.p1Score,
    p2Score: room.p2Score,
    rally: room.rallyCount,
  });

  if (room.isOvertime || room.p1Score >= room.targetScore || room.p2Score >= room.targetScore) {
    room.winner = room.p1Score > room.p2Score ? 'p1' : 'p2';
  }
}

function stepRoom(room: Room, rawDt: number): void {
  const dt = Math.min(rawDt, 0.05);
  if (room.phase === 'countdown') {
    room.countdownTimer -= dt;
    if (room.countdownTimer <= 0) {
      room.phase = 'playing';
      pushEvent(room, { kind: 'go' });
    }
    return;
  }

  if (room.phase === 'goal') {
    room.goalPauseTimer -= dt;
    if (room.goalPauseTimer <= 0) {
      if (room.winner) {
        room.phase = 'gameover';
        pushEvent(room, { kind: 'gameover', winner: room.winner, p1Score: room.p1Score, p2Score: room.p2Score });
      } else {
        room.goalLocked = false;
        room.rallyCount = 0;
        resetPositions(room);
        spawnBall(room, room.lastScorer === 'p1' ? 'p2' : 'p1');
        room.powerUps = [];
        room.phase = 'countdown';
        room.countdownTimer = 2.0;
      }
    }
    return;
  }

  if (room.phase !== 'playing') return;

  if (room.slowMoTimer > 0) room.slowMoTimer = Math.max(0, room.slowMoTimer - dt);
  const effDt = room.slowMoTimer > 0 ? dt * 0.45 : dt;

  if (!room.isOvertime) {
    room.timeRemaining -= dt;
    if (room.timeRemaining <= 0) {
      room.timeRemaining = 0;
      if (room.p1Score === room.p2Score) {
        room.isOvertime = true;
        pushEvent(room, { kind: 'overtime' });
      } else {
        room.winner = room.p1Score > room.p2Score ? 'p1' : 'p2';
        room.phase = 'gameover';
        pushEvent(room, { kind: 'gameover', winner: room.winner, p1Score: room.p1Score, p2Score: room.p2Score });
        return;
      }
    }
  }

  const [s1, s2] = getTagged(room);
  for (const s of [s1, s2]) {
    if (s.dashCooldown > 0) s.dashCooldown = Math.max(0, s.dashCooldown - dt);
    if (s.frozenTimer > 0) s.frozenTimer = Math.max(0, s.frozenTimer - dt);
    if (s.megaTimer > 0) {
      s.megaTimer = Math.max(0, s.megaTimer - dt);
      s.radius = s.megaTimer > 0 ? ARENA.PADDLE_MEGA_RADIUS : ARENA.PADDLE_RADIUS;
    }
    if (s.wallTimer > 0) s.wallTimer = Math.max(0, s.wallTimer - dt);
    if (s.speedTimer > 0) s.speedTimer = Math.max(0, s.speedTimer - dt);
    if (s.curveTimer > 0) s.curveTimer = Math.max(0, s.curveTimer - dt);
    if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt * 5);
    if (s.swingTimer > 0) s.swingTimer = Math.max(0, s.swingTimer - dt);

    const prevX = s.x;
    const prevZ = s.z;
    if (s.frozenTimer > 0) {
      s.vx = 0;
      s.vz = 0;
    } else if (s.dashTimer > 0) {
      s.dashTimer = Math.max(0, s.dashTimer - dt);
      s.x += s.dashDx * 28 * dt;
      s.z += s.dashDz * 28 * dt;
    } else {
      const followRate = s.speedTimer > 0 ? 22 : 16.5;
      const k = 1 - Math.exp(-followRate * dt);
      s.x += (s.targetX - s.x) * k;
      s.z += (s.targetZ - s.z) * k;
    }
    clampStriker(s);
    if (s.frozenTimer <= 0) {
      s.vx = (s.x - prevX) / Math.max(dt, 0.001);
      s.vz = (s.z - prevZ) / Math.max(dt, 0.001);
    }
  }

  // Power-up spawning
  room.powerUpSpawnTimer -= dt;
  if (room.powerUpSpawnTimer <= 0 && room.powerUps.length < 2) {
    room.powerUpSpawnTimer = 7.2 + Math.random() * 3.8;
    const pool: PowerUpType[] = ['fire', 'ice', 'mega', 'multiball', 'lightning', 'wall', 'slowmo', 'curve'];
    const type = pool[Math.floor(Math.random() * pool.length)];
    room.powerUps.push({
      id: room.nextPowerUpId++,
      type,
      x: (Math.random() - 0.5) * 9.0,
      z: (Math.random() - 0.5) * 11.0,
      age: 0,
    });
  }

  const hw = ARENA.HALF_W;
  const hl = ARENA.HALF_L;
  const ghw = ARENA.GOAL_HALF_W;
  const br = ARENA.BALL_RADIUS;
  const bevel = ARENA.CORNER_BEVEL;
  const invS2 = Math.SQRT1_2;

  for (let i = room.balls.length - 1; i >= 0; i--) {
    const b = room.balls[i];
    if (Math.abs(b.spin) > 0.01) {
      b.vx += b.spin * 0.9 * effDt;
      b.spin *= Math.exp(-1.1 * effDt);
    }
    // Homing laser curve power-up
    const owner = b.lastHitter === 'p1' ? room.p1 : b.lastHitter === 'p2' ? room.p2 : null;
    if (owner && owner.curveTimer > 0) {
      const targetZ = b.lastHitter === 'p1' ? -hl : hl;
      const heading = b.lastHitter === 'p1' ? b.vz < 0 : b.vz > 0;
      if (heading && Math.abs(b.z - targetZ) > 1.2) {
        b.vx += (0 - b.x) * 3.1 * effDt;
      }
    }

    b.x += b.vx * effDt;
    b.z += b.vz * effDt;

    // Power-up pickups
    for (let p = room.powerUps.length - 1; p >= 0; p--) {
      const pu = room.powerUps[p];
      pu.age += dt;
      if (pu.age > 12) {
        room.powerUps.splice(p, 1);
        continue;
      }
      if (Math.hypot(b.x - pu.x, b.z - pu.z) < br + 0.72) {
        const who: Role = b.lastHitter ?? (b.vz < 0 ? 'p1' : 'p2');
        const actor = who === 'p1' ? room.p1 : room.p2;
        const foe = who === 'p1' ? room.p2 : room.p1;
        if (pu.type === 'fire') actor.fireReady = true;
        else if (pu.type === 'ice') foe.frozenTimer = ARENA.ICE_DURATION;
        else if (pu.type === 'mega') {
          actor.megaTimer = ARENA.MEGA_DURATION;
          actor.radius = ARENA.PADDLE_MEGA_RADIUS;
        } else if (pu.type === 'lightning') actor.speedTimer = 6.5;
        else if (pu.type === 'wall') actor.wallTimer = 7.5;
        else if (pu.type === 'slowmo') room.slowMoTimer = ARENA.SLOWMO_DURATION;
        else if (pu.type === 'curve') actor.curveTimer = ARENA.CURVE_DURATION;
        else if (pu.type === 'multiball' && room.balls.length < 3) {
          room.balls.push({
            id: room.nextBallId++,
            x: b.x,
            z: b.z,
            vx: -b.vx * 0.9,
            vz: b.vz,
            spin: 0,
            fire: false,
            lastHitter: who,
            stuckTimer: 0,
          });
        }
        pushEvent(room, { kind: 'powerup', powerType: pu.type, owner: who, x: pu.x, z: pu.z });
        room.powerUps.splice(p, 1);
      }
    }

    // Side walls
    if (b.x - br < -hw) {
      b.x = -hw + br;
      b.vx = Math.abs(b.vx) * 0.99;
      pushEvent(room, { kind: 'wall', x: -hw, z: b.z });
    } else if (b.x + br > hw) {
      b.x = hw - br;
      b.vx = -Math.abs(b.vx) * 0.99;
      pushEvent(room, { kind: 'wall', x: hw, z: b.z });
    }

    // Corner bevels
    const corners: Array<[number, number, number, number]> = [
      [-1, -1, invS2, invS2],
      [1, -1, -invS2, invS2],
      [-1, 1, invS2, -invS2],
      [1, 1, -invS2, -invS2],
    ];
    for (const [cx, cz, nx, nz] of corners) {
      const px = cx * (hw - bevel);
      const pz = cz * hl;
      const dist = (b.x - px) * nx + (b.z - pz) * nz;
      if (dist < br) {
        const push = br - dist;
        b.x += nx * push;
        b.z += nz * push;
        const vn = b.vx * nx + b.vz * nz;
        if (vn < 0) {
          b.vx -= 1.98 * vn * nx;
          b.vz -= 1.98 * vn * nz;
          pushEvent(room, { kind: 'wall', x: b.x, z: b.z });
        }
      }
    }

    // Goalposts
    const posts: Array<[number, number]> = [
      [-ghw, -hl], [ghw, -hl], [-ghw, hl], [ghw, hl],
    ];
    const minPost = br + 0.22;
    for (const [px, pz] of posts) {
      const dx = b.x - px;
      const dz = b.z - pz;
      const d = Math.hypot(dx, dz);
      if (d < minPost && d > 0.0001) {
        const nx = dx / d;
        const nz = dz / d;
        b.x = px + nx * minPost;
        b.z = pz + nz * minPost;
        const vn = b.vx * nx + b.vz * nz;
        if (vn < 0) {
          b.vx -= 1.92 * vn * nx;
          b.vz -= 1.92 * vn * nz;
          pushEvent(room, { kind: 'post', x: px, z: pz });
        }
      }
    }

    // End walls & goals
    const inMouth = Math.abs(b.x) < ghw - br * 0.48;
    if (b.z + br > hl) {
      if (Math.abs(b.x) >= ghw + br * 0.15) {
        b.z = hl - br;
        b.vz = -Math.abs(b.vz) * 0.99;
        pushEvent(room, { kind: 'wall', x: b.x, z: hl });
      } else if (room.p1.wallTimer > 0 && Math.abs(b.x) < ghw) {
        b.z = hl - br;
        b.vz = -Math.abs(b.vz) * 1.05;
        pushEvent(room, { kind: 'wall', x: b.x, z: hl });
      } else if (inMouth && b.z > hl + br * 0.35) {
        handleGoal(room, 'p2', b);
        return;
      }
    }
    if (b.z - br < -hl) {
      if (Math.abs(b.x) >= ghw + br * 0.15) {
        b.z = -hl + br;
        b.vz = Math.abs(b.vz) * 0.99;
        pushEvent(room, { kind: 'wall', x: b.x, z: -hl });
      } else if (room.p2.wallTimer > 0 && Math.abs(b.x) < ghw) {
        b.z = -hl + br;
        b.vz = Math.abs(b.vz) * 1.05;
        pushEvent(room, { kind: 'wall', x: b.x, z: -hl });
      } else if (inMouth && b.z < -hl - br * 0.35) {
        handleGoal(room, 'p1', b);
        return;
      }
    }

    // Safety net clamp
    if (Math.abs(b.z) > hl + ARENA.GOAL_DEPTH - br) {
      if (Math.abs(b.x) < ghw + 0.2) {
        handleGoal(room, b.z < 0 ? 'p1' : 'p2', b);
        return;
      }
      b.z = Math.sign(b.z) * (hl - br);
      b.vz = -Math.sign(b.z) * Math.max(Math.abs(b.vz), 8);
    }

    resolveBallStriker(room, b, s1);
    resolveBallStriker(room, b, s2);

    const spd = Math.hypot(b.vx, b.vz);
    if (spd > ARENA.MAX_BALL_SPEED) {
      const k = ARENA.MAX_BALL_SPEED / spd;
      b.vx *= k;
      b.vz *= k;
    }
    if (spd < 2.2) {
      b.stuckTimer += dt;
      if (b.stuckTimer > 0.45) {
        b.vx += -Math.sign(b.x || 1) * 9;
        b.vz += -Math.sign(b.z || 1) * 11;
        b.stuckTimer = 0;
      }
    } else {
      b.stuckTimer = 0;
    }
  }
}

function broadcastSnapshot(room: Room): void {
  const payload = {
    type: 'room:state',
    phase: room.phase,
    p1Score: room.p1Score,
    p2Score: room.p2Score,
    timeRemaining: room.timeRemaining,
    isOvertime: room.isOvertime,
    countdownValue: Math.max(1, Math.ceil(room.countdownTimer)),
    rallyCount: room.rallyCount,
    slowMoTimer: room.slowMoTimer,
    lastScorer: room.lastScorer,
    winner: room.winner,
    p1: {
      x: Number(room.p1.x.toFixed(3)),
      z: Number(room.p1.z.toFixed(3)),
      vx: Number(room.p1.vx.toFixed(2)),
      vz: Number(room.p1.vz.toFixed(2)),
      r: room.p1.radius,
      d: room.p1.dashTimer > 0 ? 1 : 0,
      dc: Number(room.p1.dashCooldown.toFixed(2)),
      f: room.p1.frozenTimer > 0 ? 1 : 0,
      fr: room.p1.fireReady ? 1 : 0,
      m: Number(room.p1.megaTimer.toFixed(2)),
      w: Number(room.p1.wallTimer.toFixed(2)),
      sp: Number(room.p1.speedTimer.toFixed(2)),
      cv: Number(room.p1.curveTimer.toFixed(2)),
      sc: Math.round(room.p1.superCharge),
      sa: room.p1.superActive ? 1 : 0,
      hf: Number(room.p1.hitFlash.toFixed(2)),
      sw: Number(room.p1.swingTimer.toFixed(2)),
    },
    p2: {
      x: Number(room.p2.x.toFixed(3)),
      z: Number(room.p2.z.toFixed(3)),
      vx: Number(room.p2.vx.toFixed(2)),
      vz: Number(room.p2.vz.toFixed(2)),
      r: room.p2.radius,
      d: room.p2.dashTimer > 0 ? 1 : 0,
      dc: Number(room.p2.dashCooldown.toFixed(2)),
      f: room.p2.frozenTimer > 0 ? 1 : 0,
      fr: room.p2.fireReady ? 1 : 0,
      m: Number(room.p2.megaTimer.toFixed(2)),
      w: Number(room.p2.wallTimer.toFixed(2)),
      sp: Number(room.p2.speedTimer.toFixed(2)),
      cv: Number(room.p2.curveTimer.toFixed(2)),
      sc: Math.round(room.p2.superCharge),
      sa: room.p2.superActive ? 1 : 0,
      hf: Number(room.p2.hitFlash.toFixed(2)),
      sw: Number(room.p2.swingTimer.toFixed(2)),
    },
    balls: room.balls.map((b) => ({
      id: b.id,
      x: Number(b.x.toFixed(3)),
      z: Number(b.z.toFixed(3)),
      vx: Number(b.vx.toFixed(2)),
      vz: Number(b.vz.toFixed(2)),
      fire: b.fire ? 1 : 0,
      hitter: b.lastHitter,
    })),
    powerUps: room.powerUps.map((p) => ({
      id: p.id,
      type: p.type,
      x: Number(p.x.toFixed(2)),
      z: Number(p.z.toFixed(2)),
    })),
    events: room.pendingEvents,
  };
  room.pendingEvents = [];
  broadcastRoom(room, payload);
}

// 60Hz authoritative room simulation loop (30Hz network state broadcast)
let lastLoopMs = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(0.05, (now - lastLoopMs) / 1000);
  lastLoopMs = now;
  for (const [code, room] of rooms) {
    // Cleanup stale empty rooms older than 10 minutes
    const anyConn = !!room.players.p1?.connected || !!room.players.p2?.connected;
    if (!anyConn && now - room.createdAt > 120_000) {
      rooms.delete(code);
      continue;
    }
    if (room.phase === 'countdown' || room.phase === 'playing' || room.phase === 'goal') {
      stepRoom(room, dt);
      room.broadcastAccum += dt;
      if (room.broadcastAccum >= 1 / 30 || room.pendingEvents.length > 0) {
        room.broadcastAccum = 0;
        broadcastSnapshot(room);
      }
    }
  }
}, 1000 / 60);

function getLanIps(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  // Configurable CORS for mobile APK / Iran VPS custom domains
  app.use('/api', (req, res, next) => {
    const origin = String(req.headers.origin || '');
    if (origin) {
      const isLocalOrigin =
        /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/i.test(origin) ||
        origin === 'https://localhost' ||
        origin === 'capacitor://localhost';
      if (isLocalOrigin || ALLOWED_CORS_ORIGINS.includes(origin) || ALLOWED_CORS_ORIGINS.includes('*')) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'solar-striker-server',
      mode: API_ONLY ? 'api-only' : 'full',
      uptimeSec: Math.round(process.uptime()),
      playersRanked: leaderboard.length,
      activeRooms: rooms.size,
      publicRooms: getOpenPublicRooms().length,
      onlinePlayers: countOnlinePlayers(),
      timestamp: Date.now(),
    });
  });

  app.get('/api/config', (_req, res) => {
    res.json({
      region: process.env.SERVER_REGION || 'IR-Ready',
      mode: API_ONLY ? 'api-only' : 'full',
      leaderboardEnabled: true,
      multiplayerEnabled: true,
      wsPath: '/ws',
      publicUrl: process.env.PUBLIC_SERVER_URL || '',
    });
  });

  app.get('/api/vps-bundle', (_req, res) => {
    try {
      const serverTsPath = path.join(__dirname, 'server.ts');
      const dockerfilePath = path.join(__dirname, 'Dockerfile.api');
      if (!fs.existsSync(serverTsPath)) {
        res.status(404).json({ ok: false, error: 'server.ts not found on this host.' });
        return;
      }
      const serverB64 = fs.readFileSync(serverTsPath).toString('base64');
      const dockerB64 = fs.existsSync(dockerfilePath)
        ? fs.readFileSync(dockerfilePath).toString('base64')
        : '';

      const script = [
        '#!/usr/bin/env bash',
        'set -euo pipefail',
        'APP_DIR="/opt/solar-striker-api"',
        'SERVICE_NAME="solar-striker-api"',
        'pick_free_port() {',
        '  local p=""',
        '  for _ in $(seq 1 60); do',
        '    p=$((35000 + RANDOM % 20000))',
        '    if ! ss -ltn 2>/dev/null | awk \'{print $4}\' | grep -qE "[:.]${p}$"; then',
        '      echo "$p"; return 0',
        '    fi',
        '  done',
        '  echo "47831"',
        '}',
        'PORT="${PORT:-$(pick_free_port)}"',
        'PUBLIC_IP="$(curl -fsS --max-time 4 https://api.ipify.org 2>/dev/null || hostname -I | awk \'{print $1}\')"',
        'echo "==> Installing standalone Solar Striker API in ${APP_DIR} on free port ${PORT}..."',
        'mkdir -p "${APP_DIR}/data"',
        `base64 -d <<'__SERVER_B64__' > "\${APP_DIR}/server.ts"\n${serverB64}\n__SERVER_B64__`,
        ...(dockerB64
          ? [`base64 -d <<'__DOCKER_B64__' > "\${APP_DIR}/Dockerfile.api"\n${dockerB64}\n__DOCKER_B64__`]
          : []),
        'if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1 && [ -f "${APP_DIR}/Dockerfile.api" ]; then',
        '  echo "==> Docker detected: running isolated container ${SERVICE_NAME}..."',
        '  docker rm -f "${SERVICE_NAME}" >/dev/null 2>&1 || true',
        '  docker build -f "${APP_DIR}/Dockerfile.api" -t "${SERVICE_NAME}:latest" "${APP_DIR}"',
        '  docker run -d --name "${SERVICE_NAME}" --restart unless-stopped -p "0.0.0.0:${PORT}:${PORT}" -e "NODE_ENV=production" -e "API_ONLY=1" -e "PORT=${PORT}" -e "DATA_DIR=/app/data" -e "SERVER_REGION=IR-VPS" -e "CORS_ORIGINS=*" -v "${APP_DIR}/data:/app/data" "${SERVICE_NAME}:latest" >/dev/null',
        'else',
        '  if ! command -v node >/dev/null 2>&1; then',
        '    echo "ERROR: Neither Docker nor Node.js is installed."',
        '    echo "Install Node 22 or Docker safely, then re-run this script."',
        '    exit 1',
        '  fi',
        '  echo "==> Installing lightweight dependencies inside ${APP_DIR} only..."',
        '  (cd "${APP_DIR}" && [ -f package.json ] || npm init -y >/dev/null 2>&1; npm install --no-audit --no-fund express@4.21.2 ws@8.18.0 tsx@4.21.0 >/dev/null)',
        '  NODE_BIN="$(command -v npx)"',
        '  cat > "/etc/systemd/system/${SERVICE_NAME}.service" <<EOF',
        '[Unit]',
        'Description=Solar Striker 3D API (Leaderboard & Multiplayer WS)',
        'After=network.target',
        '[Service]',
        'Type=simple',
        'WorkingDirectory=${APP_DIR}',
        'Environment=NODE_ENV=production',
        'Environment=API_ONLY=1',
        'Environment=PORT=${PORT}',
        'Environment=DATA_DIR=${APP_DIR}/data',
        'Environment=SERVER_REGION=IR-VPS',
        'Environment=CORS_ORIGINS=*',
        'ExecStart=${NODE_BIN} tsx ${APP_DIR}/server.ts',
        'Restart=always',
        'RestartSec=4',
        '[Install]',
        'WantedBy=multi-user.target',
        'EOF',
        '  systemctl daemon-reload',
        '  systemctl enable --now "${SERVICE_NAME}" >/dev/null',
        'fi',
        'if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then',
        '  ufw allow "${PORT}/tcp" comment "Solar Striker API" >/dev/null',
        'fi',
        'echo "http://${PUBLIC_IP}:${PORT}" > "${APP_DIR}/server_url.txt"',
        'sleep 2',
        'curl -fsS "http://127.0.0.1:${PORT}/api/health" || true',
        'echo ""',
        'echo "=========================================================="',
        'echo " READY! Paste this address inside the game:"',
        'echo "   http://${PUBLIC_IP}:${PORT}"',
        'echo "=========================================================="',
        '',
      ].join('\n');

      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="solar-striker-vps-setup.sh"');
      res.send(script);
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to generate VPS installer.' });
    }
  });

  app.get('/api/leaderboard', (req, res) => {
    const rawSort = String(req.query.sort || 'mmr');
    const sort: LeaderboardSort =
      rawSort === 'wins' || rawSort === 'survival' || rawSort === 'speed' ? rawSort : 'mmr';
    const limit = clampInt(req.query.limit ?? 50, 5, 100);
    const playerId = String(req.query.playerId || '').trim().slice(0, 64);

    const sorted = sortLeaderboard(sort);
    const top = sorted.slice(0, limit).map((e, i) => publicEntry(e, i + 1));
    let myEntry = null;
    if (playerId) {
      const idx = sorted.findIndex((e) => e.playerId === playerId);
      if (idx >= 0) myEntry = publicEntry(sorted[idx], idx + 1);
    }
    res.json({
      sort,
      totalPlayers: sorted.length,
      entries: top,
      me: myEntry,
      updatedAt: Date.now(),
    });
  });

  app.post('/api/leaderboard/submit', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ ok: false, error: 'درخواست‌ها بیش از حد مجاز است. کمی صبر کنید.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const playerId = String(body.playerId || '').trim();
    const playerToken = String(body.playerToken || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(playerId) || playerToken.length < 16 || playerToken.length > 128) {
      res.status(400).json({ ok: false, error: 'شناسه بازیکن نامعتبر است.' });
      return;
    }

    const incomingHash = hashToken(playerToken);
    const name = sanitizePlayerName(body.name);
    const skin = VALID_SKINS.has(String(body.skin)) ? String(body.skin) : 'striker';
    const mmr = clampInt(body.mmr, 0, 5000);
    const wins = clampInt(body.wins, 0, 20000);
    const bestSurvival = clampInt(body.bestSurvival, 0, 1500);
    const fastestShotKmh = clampInt(body.fastestShotKmh, 0, 240);
    const level = clampInt(body.level, 1, 99);

    const existingIdx = leaderboard.findIndex((e) => e.playerId === playerId);
    if (existingIdx >= 0) {
      const existing = leaderboard[existingIdx];
      // Verify ownership token using constant-time comparison
      const a = Buffer.from(existing.tokenHash, 'hex');
      const b = Buffer.from(incomingHash, 'hex');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ ok: false, error: 'اجازه به‌روزرسانی این رکورد را ندارید.' });
        return;
      }
      // Monotonic safety bounds prevent sudden spoofed jumps
      existing.name = name;
      existing.skin = skin;
      existing.mmr = Math.min(mmr, Math.max(existing.mmr + 180, 1200));
      existing.wins = Math.max(existing.wins, Math.min(wins, existing.wins + 25));
      existing.bestSurvival = Math.max(existing.bestSurvival, bestSurvival);
      existing.fastestShotKmh = Math.max(existing.fastestShotKmh, fastestShotKmh);
      existing.level = Math.max(existing.level, Math.min(level, existing.level + 5));
      existing.updatedAt = Date.now();
    } else {
      leaderboard.push({
        playerId,
        tokenHash: incomingHash,
        name,
        mmr,
        wins,
        bestSurvival,
        fastestShotKmh,
        level,
        skin,
        updatedAt: Date.now(),
      });
      if (leaderboard.length > MAX_LEADERBOARD_ENTRIES) {
        leaderboard = sortLeaderboard('mmr').slice(0, MAX_LEADERBOARD_ENTRIES);
      }
    }

    scheduleSaveLeaderboard();

    const sorted = sortLeaderboard('mmr');
    const rankIdx = sorted.findIndex((e) => e.playerId === playerId);
    res.json({
      ok: true,
      rank: rankIdx >= 0 ? rankIdx + 1 : sorted.length,
      totalPlayers: sorted.length,
      me: rankIdx >= 0 ? publicEntry(sorted[rankIdx], rankIdx + 1) : null,
    });
  });

  app.get('/api/network-info', (_req, res) => {
    const ips = getLanIps();
    res.json({
      ips,
      port: PORT,
      wsPath: '/ws',
      activeRooms: rooms.size,
      urls: ips.map((ip) => `http://${ip}:${PORT}`),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    const open = getOpenPublicRooms();
    let privateCount = 0;
    for (const r of rooms.values()) {
      if (!r.isPublic && r.players.p1?.connected) privateCount++;
    }
    res.json({
      count: rooms.size,
      totalPublic: open.length,
      privateCount,
      onlinePlayers: countOnlinePlayers(),
      open,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    allClients.add(ws);
    sendJson(ws, {
      type: 'rooms:list',
      open: getOpenPublicRooms(),
      onlinePlayers: countOnlinePlayers(),
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      const type = String(msg.type || '');

      if (type === 'ping') {
        sendJson(ws, { type: 'pong', t: msg.t });
        return;
      }

      if (type === 'rooms:list') {
        sendJson(ws, {
          type: 'rooms:list',
          open: getOpenPublicRooms(),
          onlinePlayers: countOnlinePlayers(),
        });
        return;
      }

      if (type === 'room:create') {
        detachSocketFromRoom(ws, true);
        const arenaId = String(msg.arenaId || 'desert');
        const targetScore = Number(msg.targetScore || 5);
        const isPublic = msg.isPublic !== false;
        const rawProfile = (msg.profile as PlayerProfile) || {
          name: 'میزبان', skin: 'striker', ball: 'solar', trail: 'solar', goalFx: 'volcano',
        };
        const safeName = sanitizePlayerName(rawProfile.name);
        const profile: PlayerProfile = {
          ...rawProfile,
          name: safeName,
          skin: VALID_SKINS.has(String(rawProfile.skin)) ? String(rawProfile.skin) : 'striker',
        };
        const roomName = sanitizeRoomName(msg.roomName, safeName);
        const room = createRoom(arenaId, targetScore, isPublic, roomName);
        room.players.p1 = { ws, role: 'p1', profile, connected: true, rematchReady: false };
        socketMeta.set(ws, { roomCode: room.code, role: 'p1' });
        sendJson(ws, {
          type: 'room:joined',
          code: room.code,
          role: 'p1',
          arenaId: room.arenaId,
          targetScore: room.targetScore,
          isPublic: room.isPublic,
          roomName: room.roomName,
        });
        broadcastRoom(room, serializeLobby(room));
        broadcastRoomsList();
        return;
      }

      if (type === 'room:join') {
        detachSocketFromRoom(ws, true);
        const code = String(msg.code || '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room || !room.players.p1?.connected) {
          sendJson(ws, { type: 'room:error', message: 'اتاقی با این کد پیدا نشد!' });
          return;
        }
        if (room.players.p2?.connected) {
          sendJson(ws, { type: 'room:error', message: 'این اتاق پر است (۲ بازیکن داخل آن هستند).' });
          return;
        }
        const rawProfile = (msg.profile as PlayerProfile) || {
          name: 'مهمان', skin: 'striker', ball: 'solar', trail: 'solar', goalFx: 'volcano',
        };
        const profile: PlayerProfile = {
          ...rawProfile,
          name: sanitizePlayerName(rawProfile.name),
          skin: VALID_SKINS.has(String(rawProfile.skin)) ? String(rawProfile.skin) : 'striker',
        };
        room.players.p2 = { ws, role: 'p2', profile, connected: true, rematchReady: false };
        socketMeta.set(ws, { roomCode: room.code, role: 'p2' });
        sendJson(ws, {
          type: 'room:joined',
          code: room.code,
          role: 'p2',
          arenaId: room.arenaId,
          targetScore: room.targetScore,
          isPublic: room.isPublic,
          roomName: room.roomName,
        });
        broadcastRoom(room, serializeLobby(room));
        if (room.isPublic) broadcastRoomsList();
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;

      if (type === 'room:start' && meta.role === 'p1') {
        if (room.players.p1?.connected && room.players.p2?.connected) {
          startRoomMatch(room);
        }
        return;
      }

      if (type === 'room:rematch') {
        const pl = room.players[meta.role];
        if (pl) pl.rematchReady = true;
        if (room.players.p1?.rematchReady && room.players.p2?.rematchReady) {
          startRoomMatch(room);
        } else {
          broadcastRoom(room, serializeLobby(room));
        }
        return;
      }

      if (type === 'room:input') {
        const s = meta.role === 'p1' ? room.p1 : room.p2;
        if (typeof msg.x === 'number' && Number.isFinite(msg.x)) {
          s.targetX = Math.max(-ARENA.HALF_W, Math.min(ARENA.HALF_W, msg.x));
        }
        if (typeof msg.z === 'number' && Number.isFinite(msg.z)) {
          s.targetZ = Math.max(-ARENA.HALF_L, Math.min(ARENA.HALF_L, msg.z));
        }
        if (msg.dash) triggerStrikerDash(room, meta.role);
        if (msg.superShot) triggerStrikerSuper(room, meta.role);
        return;
      }

      if (type === 'room:emote') {
        const text = String(msg.text || '').slice(0, 24);
        if (text) {
          broadcastRoom(room, { type: 'room:emote', role: meta.role, text });
        }
        return;
      }

      if (type === 'room:leave') {
        detachSocketFromRoom(ws, true);
        broadcastRoomsList();
      }
    });

    ws.on('close', () => {
      allClients.delete(ws);
      detachSocketFromRoom(ws, true);
      broadcastRoomsList();
    });
  });

  const distPath = path.resolve(__dirname, 'dist');
  const hasDist = fs.existsSync(path.join(distPath, 'index.html'));

  if (!isProd && !API_ONLY) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (!API_ONLY && hasDist) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    // Lightweight API-only mode (Leaderboard + Online Multiplayer WebSocket only)
    app.get('/', (_req, res) => {
      res.json({
        ok: true,
        service: 'solar-striker-server',
        mode: 'api-only',
        endpoints: ['/api/health', '/api/config', '/api/leaderboard', '/api/leaderboard/submit', '/api/rooms', '/ws'],
      });
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    const ips = getLanIps();
    console.log(`Solar Striker server (${API_ONLY ? 'api-only' : 'full'}) ready on http://0.0.0.0:${PORT}`);
    if (ips.length) {
      console.log(`Hotspot / LAN URLs: ${ips.map((ip) => `http://${ip}:${PORT}`).join(' | ')}`);
    }
  });
}

bootstrap().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
