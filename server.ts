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
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const TICKETS_FILE = path.join(DATA_DIR, 'tickets.json');
const APP_CONFIG_FILE = path.join(DATA_DIR, 'app-config.json');
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');
const ALLOWED_CORS_ORIGINS = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_LEADERBOARD_ENTRIES = 500;
const VALID_SKINS = new Set(['striker', 'samurai', 'valkyrie', 'titan']);
const VALID_ARENAS = new Set(['desert', 'arctic', 'tokyo', 'magma']);
const VALID_BALLS = new Set(['solar', 'frost', 'void', 'obsidian']);
const VALID_TRAILS = new Set(['solar', 'neon', 'frost', 'dragon']);
const VALID_GOAL_FX = new Set(['volcano', 'thunder', 'aurora', 'goldnova']);
const VALID_TICKET_CATEGORIES = new Set(['bug', 'account', 'coin', 'report', 'suggestion']);
const BALL_PRICES: Record<string, number> = { solar: 0, frost: 180, void: 340, obsidian: 580 };
const TRAIL_PRICES: Record<string, number> = { solar: 0, frost: 160, neon: 320, dragon: 520 };
const GOAL_FX_PRICES: Record<string, number> = { volcano: 0, thunder: 200, aurora: 380, goldnova: 620 };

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
function checkRateLimit(ip: string, maxPerMin = 24, bucket = 'default'): boolean {
  const now = Date.now();
  const key = `${bucket}:${ip}`;
  const rec = submitHits.get(key);
  if (!rec || now > rec.resetAt) {
    submitHits.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (rec.count >= maxPerMin) return false;
  rec.count++;
  return true;
}

// ============================================================
// Accounts (Numeric IDs + scrypt Passwords), Tickets, AppConfig, Admin
// ============================================================

interface UserAccount {
  numericId: number;
  playerId: string;
  username: string;
  displayName: string;
  passwordSalt: string;
  passwordHash: string;
  coins: number;
  xp: number;
  mmr: number;
  wins: number;
  losses: number;
  bestStreak: number;
  bestSurvivalRally: number;
  fastestShotKmh: number;
  totalGoals: number;
  cupsWon: number;
  equippedArena: string;
  equippedSkin: string;
  equippedBall: string;
  equippedTrail: string;
  equippedGoalFx: string;
  unlockedArenas: string[];
  unlockedSkins: string[];
  unlockedBalls: string[];
  unlockedTrails: string[];
  unlockedGoalFx: string[];
  upgrades: { power: number; speed: number; charge: number };
  banned: boolean;
  banReason: string;
  createdAt: number;
  lastLoginAt: number;
  updatedAt: number;
}

interface TicketMessage {
  sender: 'user' | 'admin';
  name: string;
  text: string;
  at: number;
}

interface SupportTicket {
  id: number;
  numericId: number;
  authorName: string;
  category: string;
  subject: string;
  status: 'open' | 'answered' | 'closed';
  messages: TicketMessage[];
  createdAt: number;
  updatedAt: number;
}

interface RemoteAppConfig {
  latestVersionCode: number;
  latestVersionName: string;
  minVersionCode: number;
  forceUpdate: boolean;
  updateTitle: string;
  updateMessage: string;
  updateUrl: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  updatedAt: number;
}

interface AdminAuthRecord {
  salt: string;
  hash: string;
  claimedAt: number;
}

function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function safeEqualText(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw || '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeUsername(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 24);
}

function safeHttpUrl(raw: unknown): string {
  const s = String(raw || '').trim().slice(0, 300);
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
    return '';
  } catch {
    return '';
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  } catch {
    // Ignore write failure on read-only FS
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

let users: UserAccount[] = (() => {
  const loaded = readJsonFile<unknown>(USERS_FILE, []);
  return Array.isArray(loaded)
    ? loaded.filter((u): u is UserAccount => !!u && typeof u.numericId === 'number' && typeof u.username === 'string')
    : [];
})();

let tickets: SupportTicket[] = (() => {
  const loaded = readJsonFile<unknown>(TICKETS_FILE, []);
  return Array.isArray(loaded)
    ? loaded.filter((t): t is SupportTicket => !!t && typeof t.id === 'number' && Array.isArray(t.messages))
    : [];
})();

const DEFAULT_APP_CONFIG: RemoteAppConfig = {
  latestVersionCode: 1,
  latestVersionName: '1.0.0',
  minVersionCode: 1,
  forceUpdate: false,
  updateTitle: 'نسخه جدید آتش‌میدان منتشر شد!',
  updateMessage: 'برای ادامه بازی و دسترسی به امکانات جدید، لطفاً نسخه جدید را از مایکت دریافت کنید.',
  updateUrl: 'https://myket.ir/app/ir.danial.atashmeydan',
  maintenanceMode: false,
  maintenanceMessage: 'سرور موقتاً در حال به‌روزرسانی است. لطفاً چند دقیقه دیگر دوباره تلاش کنید.',
  updatedAt: Date.now(),
};

let appConfig: RemoteAppConfig = {
  ...DEFAULT_APP_CONFIG,
  ...readJsonFile<Partial<RemoteAppConfig>>(APP_CONFIG_FILE, {}),
};

let adminAuth: AdminAuthRecord | null = (() => {
  const rec = readJsonFile<Partial<AdminAuthRecord> | null>(ADMIN_AUTH_FILE, null);
  if (rec && typeof rec.salt === 'string' && typeof rec.hash === 'string') {
    return { salt: rec.salt, hash: rec.hash, claimedAt: Number(rec.claimedAt) || Date.now() };
  }
  return null;
})();

const userSessions = new Map<string, { numericId: number; expiresAt: number }>();
const adminSessions = new Map<string, { expiresAt: number }>();
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function extractBearerToken(req: express.Request): string {
  const auth = String(req.headers.authorization || '');
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return '';
}

function getAuthenticatedUser(req: express.Request): UserAccount | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const sess = userSessions.get(hashToken(token));
  if (!sess) return null;
  if (Date.now() > sess.expiresAt) {
    userSessions.delete(hashToken(token));
    return null;
  }
  return users.find((u) => u.numericId === sess.numericId) ?? null;
}

function isAdminRequest(req: express.Request): boolean {
  const token = extractBearerToken(req);
  if (!token) return false;
  const key = hashToken(token);
  const sess = adminSessions.get(key);
  if (!sess) return false;
  if (Date.now() > sess.expiresAt) {
    adminSessions.delete(key);
    return false;
  }
  return true;
}

function createSessionToken(map: Map<string, { expiresAt: number }>, extra?: never): string;
function createSessionToken<T extends { expiresAt: number }>(map: Map<string, T>, payload: Omit<T, 'expiresAt'>): string;
function createSessionToken<T extends { expiresAt: number }>(map: Map<string, T>, payload?: Omit<T, 'expiresAt'>): string {
  const token = crypto.randomBytes(32).toString('hex');
  const key = hashToken(token);
  map.set(key, { ...(payload || {}), expiresAt: Date.now() + SESSION_TTL_MS } as T);
  return token;
}

function nextNumericUserId(): number {
  let maxId = 10000;
  for (const u of users) {
    if (u.numericId > maxId) maxId = u.numericId;
  }
  return maxId + 1;
}

function nextTicketId(): number {
  let maxId = 1000;
  for (const t of tickets) {
    if (t.id > maxId) maxId = t.id;
  }
  return maxId + 1;
}

function publicUser(u: UserAccount) {
  return {
    numericId: u.numericId,
    playerId: u.playerId,
    username: u.username,
    displayName: u.displayName,
    coins: u.coins,
    xp: u.xp,
    mmr: u.mmr,
    wins: u.wins,
    losses: u.losses,
    bestStreak: u.bestStreak,
    bestSurvivalRally: u.bestSurvivalRally,
    fastestShotKmh: u.fastestShotKmh,
    totalGoals: u.totalGoals,
    cupsWon: u.cupsWon,
    equippedArena: u.equippedArena,
    equippedSkin: u.equippedSkin,
    equippedBall: u.equippedBall,
    equippedTrail: u.equippedTrail,
    equippedGoalFx: u.equippedGoalFx,
    unlockedArenas: u.unlockedArenas,
    unlockedSkins: u.unlockedSkins,
    unlockedBalls: u.unlockedBalls,
    unlockedTrails: u.unlockedTrails,
    unlockedGoalFx: u.unlockedGoalFx,
    upgrades: u.upgrades,
    banned: u.banned,
    banReason: u.banReason,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
    updatedAt: u.updatedAt,
  };
}

function sanitizeStringArray(raw: unknown, allowed: Set<string>, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return fallback;
  const out = new Set<string>(fallback);
  for (const item of raw) {
    const s = String(item || '');
    if (allowed.has(s)) out.add(s);
  }
  return [...out];
}

function persistUsers(): void {
  writeJsonAtomic(USERS_FILE, users);
}

function persistTickets(): void {
  writeJsonAtomic(TICKETS_FILE, tickets);
}

function persistAppConfig(): void {
  writeJsonAtomic(APP_CONFIG_FILE, appConfig);
}

function getEnvAdminPassword(): string {
  return String(process.env.ADMIN_PASSWORD || '').trim();
}

function checkAdminPassword(candidate: string): boolean {
  const envPw = getEnvAdminPassword();
  if (envPw) return safeEqualText(candidate, envPw);
  if (adminAuth) return verifyPassword(candidate, adminAuth.salt, adminAuth.hash);
  return false;
}

function revokeUserSessions(numericId: number): void {
  for (const [k, v] of userSessions.entries()) {
    if (v.numericId === numericId) userSessions.delete(k);
  }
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

interface MatchCosmetics {
  ball: string;
  ballOwnerRole: Role;
  ballOwnerName: string;
  ballPrice: number;
  trail: string;
  trailOwnerName: string;
  goalFx: string;
  goalFxOwnerName: string;
}

function resolveMatchCosmetics(room: Room): MatchCosmetics {
  const p1 = room.players.p1?.connected ? room.players.p1.profile : null;
  const p2 = room.players.p2?.connected ? room.players.p2.profile : null;

  const p1Ball = p1 && VALID_BALLS.has(p1.ball) ? p1.ball : 'solar';
  const p2Ball = p2 && VALID_BALLS.has(p2.ball) ? p2.ball : 'solar';
  const p1BallPrice = p1 ? (BALL_PRICES[p1Ball] ?? 0) : -1;
  const p2BallPrice = p2 ? (BALL_PRICES[p2Ball] ?? 0) : -1;
  const ballWinner: Role = p2BallPrice > p1BallPrice ? 'p2' : 'p1';
  const ballProfile = ballWinner === 'p2' ? p2 : p1;
  const ball = ballWinner === 'p2' ? p2Ball : p1Ball;
  const ballPrice = ballWinner === 'p2' ? Math.max(0, p2BallPrice) : Math.max(0, p1BallPrice);

  const p1Trail = p1 && VALID_TRAILS.has(p1.trail) ? p1.trail : 'solar';
  const p2Trail = p2 && VALID_TRAILS.has(p2.trail) ? p2.trail : 'solar';
  const p1TrailPrice = p1 ? (TRAIL_PRICES[p1Trail] ?? 0) : -1;
  const p2TrailPrice = p2 ? (TRAIL_PRICES[p2Trail] ?? 0) : -1;
  const trailWinner: Role =
    p2TrailPrice > p1TrailPrice ? 'p2' : p1TrailPrice > p2TrailPrice ? 'p1' : ballWinner;
  const trail = trailWinner === 'p2' ? p2Trail : p1Trail;
  const trailProfile = trailWinner === 'p2' ? p2 : p1;

  const p1Fx = p1 && VALID_GOAL_FX.has(p1.goalFx) ? p1.goalFx : 'volcano';
  const p2Fx = p2 && VALID_GOAL_FX.has(p2.goalFx) ? p2.goalFx : 'volcano';
  const p1FxPrice = p1 ? (GOAL_FX_PRICES[p1Fx] ?? 0) : -1;
  const p2FxPrice = p2 ? (GOAL_FX_PRICES[p2Fx] ?? 0) : -1;
  const fxWinner: Role =
    p2FxPrice > p1FxPrice ? 'p2' : p1FxPrice > p2FxPrice ? 'p1' : ballWinner;
  const goalFx = fxWinner === 'p2' ? p2Fx : p1Fx;
  const fxProfile = fxWinner === 'p2' ? p2 : p1;

  return {
    ball,
    ballOwnerRole: ballWinner,
    ballOwnerName: ballProfile?.name || 'میزبان',
    ballPrice,
    trail,
    trailOwnerName: trailProfile?.name || 'میزبان',
    goalFx,
    goalFxOwnerName: fxProfile?.name || 'میزبان',
  };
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
  const matchCosmetics = resolveMatchCosmetics(room);
  broadcastRoom(room, {
    type: 'room:start',
    arenaId: room.arenaId,
    targetScore: room.targetScore,
    matchCosmetics,
    players: {
      p1: room.players.p1?.connected ? room.players.p1.profile : null,
      p2: room.players.p2?.connected ? room.players.p2.profile : null,
    },
  });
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
    matchCosmetics: resolveMatchCosmetics(room),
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
    const isAuthenticatedPath =
      req.path.startsWith('/auth') ||
      req.path.startsWith('/profile') ||
      req.path.startsWith('/tickets') ||
      req.path.startsWith('/admin');

    if (origin) {
      const isLocalOrigin =
        /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/i.test(origin) ||
        origin === 'https://localhost' ||
        origin === 'capacitor://localhost';
      const explicitlyAllowed = ALLOWED_CORS_ORIGINS.includes(origin);
      const wildcardAllowed = !isAuthenticatedPath && ALLOWED_CORS_ORIGINS.includes('*');
      if (isLocalOrigin || explicitlyAllowed || wildcardAllowed) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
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
      service: 'atashmeydan-server',
      mode: API_ONLY ? 'api-only' : 'full',
      uptimeSec: Math.round(process.uptime()),
      playersRanked: leaderboard.length,
      totalUsers: users.length,
      openTickets: tickets.filter((t) => t.status === 'open').length,
      activeRooms: rooms.size,
      publicRooms: getOpenPublicRooms().length,
      onlinePlayers: countOnlinePlayers(),
      forceUpdate: appConfig.forceUpdate,
      timestamp: Date.now(),
    });
  });

  app.get('/api/app-status', (_req, res) => {
    res.json({
      ok: true,
      ...appConfig,
      onlinePlayers: countOnlinePlayers(),
      publicRooms: getOpenPublicRooms().length,
      timestamp: Date.now(),
    });
  });

  app.get('/api/config', (_req, res) => {
    res.json({
      region: process.env.SERVER_REGION || 'IR-VPS',
      mode: API_ONLY ? 'api-only' : 'full',
      leaderboardEnabled: true,
      multiplayerEnabled: true,
      accountsEnabled: true,
      ticketsEnabled: true,
      wsPath: '/ws',
      publicUrl: process.env.PUBLIC_SERVER_URL || '',
    });
  });

  // ---------------- Auth & Player Profile ----------------
  app.post('/api/auth/register', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(ip, 10, 'register')) {
      res.status(429).json({ ok: false, error: 'تعداد تلاش بیش از حد مجاز است. کمی صبر کنید.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const username = sanitizeUsername(body.username);
    const password = String(body.password || '');
    const displayName = sanitizePlayerName(body.displayName || username);

    if (username.length < 3) {
      res.status(400).json({ ok: false, error: 'نام کاربری باید حداقل ۳ حرف انگلیسی یا عدد باشد.' });
      return;
    }
    if (password.length < 4 || password.length > 72) {
      res.status(400).json({ ok: false, error: 'رمز عبور باید حداقل ۴ کاراکتر باشد.' });
      return;
    }
    if (users.some((u) => u.username === username)) {
      res.status(409).json({ ok: false, error: 'این نام کاربری قبلاً ثبت شده است.' });
      return;
    }

    const numericId = nextNumericUserId();
    const { salt, hash } = hashPassword(password);
    const now = Date.now();
    const seed = (body.initialStats || {}) as Record<string, unknown>;

    const user: UserAccount = {
      numericId,
      playerId: `usr_${numericId}`,
      username,
      displayName,
      passwordSalt: salt,
      passwordHash: hash,
      coins: 320,
      xp: clampInt(seed.xp, 0, 50000),
      mmr: clampInt(seed.mmr ?? 1000, 500, 1500),
      wins: 0,
      losses: 0,
      bestStreak: 0,
      bestSurvivalRally: clampInt(seed.bestSurvivalRally, 0, 300),
      fastestShotKmh: clampInt(seed.fastestShotKmh, 0, 180),
      totalGoals: 0,
      cupsWon: 0,
      equippedArena: VALID_ARENAS.has(String(seed.equippedArena)) ? String(seed.equippedArena) : 'desert',
      equippedSkin: VALID_SKINS.has(String(seed.equippedSkin)) ? String(seed.equippedSkin) : 'striker',
      equippedBall: VALID_BALLS.has(String(seed.equippedBall)) ? String(seed.equippedBall) : 'solar',
      equippedTrail: VALID_TRAILS.has(String(seed.equippedTrail)) ? String(seed.equippedTrail) : 'solar',
      equippedGoalFx: VALID_GOAL_FX.has(String(seed.equippedGoalFx)) ? String(seed.equippedGoalFx) : 'volcano',
      unlockedArenas: ['desert'],
      unlockedSkins: ['striker'],
      unlockedBalls: ['solar'],
      unlockedTrails: ['solar'],
      unlockedGoalFx: ['volcano'],
      upgrades: { power: 1, speed: 1, charge: 1 },
      banned: false,
      banReason: '',
      createdAt: now,
      lastLoginAt: now,
      updatedAt: now,
    };

    users.push(user);
    persistUsers();
    const token = createSessionToken(userSessions, { numericId: user.numericId });
    res.status(201).json({ ok: true, token, user: publicUser(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(ip, 15, 'login')) {
      res.status(429).json({ ok: false, error: 'تلاش بیش از حد مجاز. کمی صبر کنید.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const rawIdentifier = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!rawIdentifier || !password) {
      res.status(400).json({ ok: false, error: 'نام کاربری (یا شناسه عددی) و رمز را وارد کنید.' });
      return;
    }

    const user = /^\d+$/.test(rawIdentifier)
      ? users.find((u) => u.numericId === Number(rawIdentifier))
      : users.find((u) => u.username === sanitizeUsername(rawIdentifier));

    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ ok: false, error: 'نام کاربری یا رمز عبور اشتباه است.' });
      return;
    }
    if (user.banned) {
      res.status(403).json({
        ok: false,
        banned: true,
        error: user.banReason
          ? `حساب شما مسدود شده است: ${user.banReason}`
          : 'حساب شما توسط مدیریت مسدود شده است.',
      });
      return;
    }

    user.lastLoginAt = Date.now();
    user.updatedAt = Date.now();
    persistUsers();
    const token = createSessionToken(userSessions, { numericId: user.numericId });
    res.json({ ok: true, token, user: publicUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) userSessions.delete(hashToken(token));
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'ابتدا وارد حساب خود شوید.' });
      return;
    }
    if (user.banned) {
      revokeUserSessions(user.numericId);
      res.status(403).json({
        ok: false,
        banned: true,
        error: user.banReason ? `حساب شما مسدود شده است: ${user.banReason}` : 'حساب شما مسدود شده است.',
      });
      return;
    }
    res.json({ ok: true, user: publicUser(user) });
  });

  app.post('/api/profile/update', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'ابتدا وارد حساب شوید.' });
      return;
    }
    if (user.banned) {
      res.status(403).json({ ok: false, banned: true, error: 'حساب شما مسدود است.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.displayName !== undefined) {
      user.displayName = sanitizePlayerName(body.displayName);
    }
    if (body.equippedArena && VALID_ARENAS.has(String(body.equippedArena))) {
      user.equippedArena = String(body.equippedArena);
    }
    if (body.equippedSkin && VALID_SKINS.has(String(body.equippedSkin))) {
      user.equippedSkin = String(body.equippedSkin);
    }
    if (body.equippedBall && VALID_BALLS.has(String(body.equippedBall))) {
      user.equippedBall = String(body.equippedBall);
    }
    if (body.equippedTrail && VALID_TRAILS.has(String(body.equippedTrail))) {
      user.equippedTrail = String(body.equippedTrail);
    }
    if (body.equippedGoalFx && VALID_GOAL_FX.has(String(body.equippedGoalFx))) {
      user.equippedGoalFx = String(body.equippedGoalFx);
    }
    user.updatedAt = Date.now();
    persistUsers();
    res.json({ ok: true, user: publicUser(user) });
  });

  app.post('/api/profile/sync', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'ابتدا وارد حساب شوید.' });
      return;
    }
    if (user.banned) {
      res.status(403).json({ ok: false, banned: true, error: 'حساب شما مسدود است.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.displayName !== undefined) user.displayName = sanitizePlayerName(body.displayName);
    if (body.mmr !== undefined) {
      const nextMmr = clampInt(body.mmr, 0, 5000);
      user.mmr = Math.min(nextMmr, user.mmr + 120);
    }
    if (body.xp !== undefined) {
      const nextXp = clampInt(body.xp, 0, 500000);
      if (nextXp > user.xp) user.xp = Math.min(nextXp, user.xp + 500);
    }
    if (body.wins !== undefined) {
      const w = clampInt(body.wins, 0, 20000);
      user.wins = Math.max(user.wins, Math.min(w, user.wins + 10));
    }
    if (body.losses !== undefined) {
      const l = clampInt(body.losses, 0, 20000);
      user.losses = Math.max(user.losses, Math.min(l, user.losses + 10));
    }
    if (body.bestStreak !== undefined) {
      user.bestStreak = Math.max(user.bestStreak, clampInt(body.bestStreak, 0, 500));
    }
    if (body.bestSurvivalRally !== undefined) {
      user.bestSurvivalRally = Math.max(user.bestSurvivalRally, clampInt(body.bestSurvivalRally, 0, 1500));
    }
    if (body.fastestShotKmh !== undefined) {
      user.fastestShotKmh = Math.max(user.fastestShotKmh, clampInt(body.fastestShotKmh, 0, 240));
    }
    if (body.totalGoals !== undefined) {
      const tg = clampInt(body.totalGoals, 0, 200000);
      user.totalGoals = Math.max(user.totalGoals, Math.min(tg, user.totalGoals + 30));
    }
    if (body.cupsWon !== undefined) {
      const cw = clampInt(body.cupsWon, 0, 5000);
      user.cupsWon = Math.max(user.cupsWon, Math.min(cw, user.cupsWon + 3));
    }
    if (body.coinsDelta !== undefined) {
      const delta = clampInt(body.coinsDelta, -5000, 1200);
      user.coins = Math.max(0, Math.min(9999999, user.coins + delta));
    }
    user.unlockedArenas = sanitizeStringArray(body.unlockedArenas, VALID_ARENAS, user.unlockedArenas);
    user.unlockedSkins = sanitizeStringArray(body.unlockedSkins, VALID_SKINS, user.unlockedSkins);
    user.unlockedBalls = sanitizeStringArray(body.unlockedBalls, VALID_BALLS, user.unlockedBalls);
    user.unlockedTrails = sanitizeStringArray(body.unlockedTrails, VALID_TRAILS, user.unlockedTrails);
    user.unlockedGoalFx = sanitizeStringArray(body.unlockedGoalFx, VALID_GOAL_FX, user.unlockedGoalFx);
    if (body.equippedArena && VALID_ARENAS.has(String(body.equippedArena))) user.equippedArena = String(body.equippedArena);
    if (body.equippedSkin && VALID_SKINS.has(String(body.equippedSkin))) user.equippedSkin = String(body.equippedSkin);
    if (body.equippedBall && VALID_BALLS.has(String(body.equippedBall))) user.equippedBall = String(body.equippedBall);
    if (body.equippedTrail && VALID_TRAILS.has(String(body.equippedTrail))) user.equippedTrail = String(body.equippedTrail);
    if (body.equippedGoalFx && VALID_GOAL_FX.has(String(body.equippedGoalFx))) user.equippedGoalFx = String(body.equippedGoalFx);
    if (body.upgrades && typeof body.upgrades === 'object') {
      const up = body.upgrades as Record<string, unknown>;
      user.upgrades = {
        power: clampInt(up.power ?? user.upgrades.power, 1, 5),
        speed: clampInt(up.speed ?? user.upgrades.speed, 1, 5),
        charge: clampInt(up.charge ?? user.upgrades.charge, 1, 5),
      };
    }
    user.updatedAt = Date.now();
    persistUsers();
    res.json({ ok: true, user: publicUser(user) });
  });

  app.post('/api/profile/change-password', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'ابتدا وارد حساب شوید.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    if (!verifyPassword(currentPassword, user.passwordSalt, user.passwordHash)) {
      res.status(403).json({ ok: false, error: 'رمز فعلی اشتباه است.' });
      return;
    }
    if (newPassword.length < 4 || newPassword.length > 72) {
      res.status(400).json({ ok: false, error: 'رمز جدید باید حداقل ۴ کاراکتر باشد.' });
      return;
    }
    const { salt, hash } = hashPassword(newPassword);
    user.passwordSalt = salt;
    user.passwordHash = hash;
    user.updatedAt = Date.now();
    persistUsers();
    res.json({ ok: true });
  });

  // ---------------- Support Tickets ----------------
  app.get('/api/tickets/mine', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'برای مشاهده تیکت‌ها ابتدا وارد حساب شوید.' });
      return;
    }
    const mine = tickets
      .filter((t) => t.numericId === user.numericId)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({ ok: true, tickets: mine });
  });

  app.post('/api/tickets', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(ip, 10, 'ticket')) {
      res.status(429).json({ ok: false, error: 'لطفاً قبل از ارسال تیکت جدید کمی صبر کنید.' });
      return;
    }
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'برای ارسال تیکت ابتدا در بخش پروفایل وارد حساب شوید.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const category = VALID_TICKET_CATEGORIES.has(String(body.category)) ? String(body.category) : 'bug';
    const subject = sanitizeText(body.subject, 64);
    const message = sanitizeText(body.message, 600);
    if (subject.length < 2 || message.length < 4) {
      res.status(400).json({ ok: false, error: 'موضوع و متن پیام تیکت را کامل بنویسید.' });
      return;
    }
    const now = Date.now();
    const ticket: SupportTicket = {
      id: nextTicketId(),
      numericId: user.numericId,
      authorName: user.displayName,
      category,
      subject,
      status: 'open',
      messages: [{ sender: 'user', name: user.displayName, text: message, at: now }],
      createdAt: now,
      updatedAt: now,
    };
    tickets.push(ticket);
    if (tickets.length > 1000) tickets = tickets.slice(-1000);
    persistTickets();
    res.status(201).json({ ok: true, ticket });
  });

  app.post('/api/tickets/:id/reply', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'ابتدا وارد حساب شوید.' });
      return;
    }
    const tid = Number(req.params.id);
    const ticket = tickets.find((t) => t.id === tid && t.numericId === user.numericId);
    if (!ticket) {
      res.status(404).json({ ok: false, error: 'تیکت پیدا نشد.' });
      return;
    }
    const text = sanitizeText((req.body || {}).message, 600);
    if (text.length < 2) {
      res.status(400).json({ ok: false, error: 'متن پاسخ را بنویسید.' });
      return;
    }
    const now = Date.now();
    ticket.messages.push({ sender: 'user', name: user.displayName, text, at: now });
    ticket.status = 'open';
    ticket.updatedAt = now;
    persistTickets();
    res.json({ ok: true, ticket });
  });

  // ---------------- Admin Panel APIs ----------------
  app.get('/api/admin/status', (_req, res) => {
    const hasEnv = Boolean(getEnvAdminPassword());
    res.json({
      ok: true,
      configured: hasEnv || Boolean(adminAuth),
      source: hasEnv ? 'env' : adminAuth ? 'claimed' : 'none',
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    if (getEnvAdminPassword() || adminAuth) {
      res.status(409).json({ ok: false, error: 'رمز مدیریت قبلاً تنظیم شده است.' });
      return;
    }
    const password = String((req.body || {}).password || '');
    if (password.length < 6 || password.length > 72) {
      res.status(400).json({ ok: false, error: 'رمز مدیریت باید حداقل ۶ کاراکتر باشد.' });
      return;
    }
    const { salt, hash } = hashPassword(password);
    adminAuth = { salt, hash, claimedAt: Date.now() };
    writeJsonAtomic(ADMIN_AUTH_FILE, adminAuth);
    const token = createSessionToken(adminSessions);
    res.status(201).json({ ok: true, token });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(ip, 10, 'admin-login')) {
      res.status(429).json({ ok: false, error: 'تلاش بیش از حد. کمی صبر کنید.' });
      return;
    }
    if (!getEnvAdminPassword() && !adminAuth) {
      res.status(400).json({ ok: false, needsSetup: true, error: 'ابتدا رمز مدیریت را ثبت کنید.' });
      return;
    }
    const password = String((req.body || {}).password || '');
    if (!checkAdminPassword(password)) {
      res.status(401).json({ ok: false, error: 'رمز مدیریت اشتباه است.' });
      return;
    }
    const token = createSessionToken(adminSessions);
    res.json({ ok: true, token });
  });

  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) adminSessions.delete(hashToken(token));
    res.json({ ok: true });
  });

  const requireAdmin: express.RequestHandler = (req, res, next) => {
    if (!isAdminRequest(req)) {
      res.status(401).json({ ok: false, error: 'دسترسی غیرمجاز. ابتدا وارد پنل مدیریت شوید.' });
      return;
    }
    next();
  };

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    res.json({
      ok: true,
      stats: {
        totalUsers: users.length,
        bannedUsers: users.filter((u) => u.banned).length,
        onlinePlayers: countOnlinePlayers(),
        activeRooms: rooms.size,
        openTickets: tickets.filter((t) => t.status === 'open').length,
        totalTickets: tickets.length,
        rankedPlayers: leaderboard.length,
      },
      appConfig,
    });
  });

  app.get('/api/admin/users', requireAdmin, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const list = users
      .filter((u) => {
        if (!q) return true;
        return (
          String(u.numericId).includes(q) ||
          u.username.includes(q) ||
          u.displayName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 200)
      .map(publicUser);
    res.json({ ok: true, total: users.length, users: list });
  });

  app.post('/api/admin/users', requireAdmin, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const username = sanitizeUsername(body.username);
    const displayName = sanitizePlayerName(body.displayName || username);
    const password = String(body.password || '');
    const coins = clampInt(body.coins ?? 320, 0, 9999999);
    if (username.length < 3 || password.length < 4) {
      res.status(400).json({ ok: false, error: 'نام کاربری (حداقل ۳) و رمز (حداقل ۴) معتبر وارد کنید.' });
      return;
    }
    if (users.some((u) => u.username === username)) {
      res.status(409).json({ ok: false, error: 'این نام کاربری تکراری است.' });
      return;
    }
    const numericId = nextNumericUserId();
    const { salt, hash } = hashPassword(password);
    const now = Date.now();
    const user: UserAccount = {
      numericId,
      playerId: `usr_${numericId}`,
      username,
      displayName,
      passwordSalt: salt,
      passwordHash: hash,
      coins,
      xp: 0,
      mmr: 1000,
      wins: 0,
      losses: 0,
      bestStreak: 0,
      bestSurvivalRally: 0,
      fastestShotKmh: 0,
      totalGoals: 0,
      cupsWon: 0,
      equippedArena: 'desert',
      equippedSkin: 'striker',
      equippedBall: 'solar',
      equippedTrail: 'solar',
      equippedGoalFx: 'volcano',
      unlockedArenas: ['desert'],
      unlockedSkins: ['striker'],
      unlockedBalls: ['solar'],
      unlockedTrails: ['solar'],
      unlockedGoalFx: ['volcano'],
      upgrades: { power: 1, speed: 1, charge: 1 },
      banned: false,
      banReason: '',
      createdAt: now,
      lastLoginAt: now,
      updatedAt: now,
    };
    users.push(user);
    persistUsers();
    res.status(201).json({ ok: true, user: publicUser(user) });
  });

  app.patch('/api/admin/users/:numericId', requireAdmin, (req, res) => {
    const id = Number(req.params.numericId);
    const user = users.find((u) => u.numericId === id);
    if (!user) {
      res.status(404).json({ ok: false, error: 'کاربر پیدا نشد.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.displayName !== undefined) user.displayName = sanitizePlayerName(body.displayName);
    if (body.coins !== undefined) user.coins = clampInt(body.coins, 0, 9999999);
    if (body.coinsDelta !== undefined) {
      user.coins = Math.max(0, Math.min(9999999, user.coins + clampInt(body.coinsDelta, -9999999, 9999999)));
    }
    if (body.mmr !== undefined) user.mmr = clampInt(body.mmr, 0, 5000);
    if (body.xp !== undefined) user.xp = clampInt(body.xp, 0, 500000);
    if (body.banned !== undefined) {
      user.banned = Boolean(body.banned);
      user.banReason = user.banned ? sanitizeText(body.banReason, 160) : '';
      if (user.banned) revokeUserSessions(user.numericId);
    }
    if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
      if (body.newPassword.length < 4 || body.newPassword.length > 72) {
        res.status(400).json({ ok: false, error: 'رمز جدید باید حداقل ۴ کاراکتر باشد.' });
        return;
      }
      const { salt, hash } = hashPassword(body.newPassword);
      user.passwordSalt = salt;
      user.passwordHash = hash;
      revokeUserSessions(user.numericId);
    }
    user.updatedAt = Date.now();
    persistUsers();
    res.json({ ok: true, user: publicUser(user) });
  });

  app.delete('/api/admin/users/:numericId', requireAdmin, (req, res) => {
    const id = Number(req.params.numericId);
    const idx = users.findIndex((u) => u.numericId === id);
    if (idx < 0) {
      res.status(404).json({ ok: false, error: 'کاربر پیدا نشد.' });
      return;
    }
    users.splice(idx, 1);
    revokeUserSessions(id);
    persistUsers();
    res.json({ ok: true });
  });

  app.get('/api/admin/tickets', requireAdmin, (req, res) => {
    const status = String(req.query.status || '').trim();
    const list = tickets
      .filter((t) => (!status || status === 'all' ? true : t.status === status))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 200);
    res.json({ ok: true, tickets: list });
  });

  app.post('/api/admin/tickets/:id/reply', requireAdmin, (req, res) => {
    const tid = Number(req.params.id);
    const ticket = tickets.find((t) => t.id === tid);
    if (!ticket) {
      res.status(404).json({ ok: false, error: 'تیکت پیدا نشد.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const text = sanitizeText(body.message, 600);
    const nextStatus = body.status === 'closed' || body.status === 'open' || body.status === 'answered'
      ? body.status
      : 'answered';
    const now = Date.now();
    if (text) {
      ticket.messages.push({ sender: 'admin', name: 'پشتیبانی آتش‌میدان', text, at: now });
    }
    ticket.status = nextStatus;
    ticket.updatedAt = now;
    persistTickets();
    res.json({ ok: true, ticket });
  });

  app.put('/api/admin/app-config', requireAdmin, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    appConfig = {
      latestVersionCode: clampInt(body.latestVersionCode ?? appConfig.latestVersionCode, 1, 9999),
      latestVersionName: sanitizeText(body.latestVersionName ?? appConfig.latestVersionName, 20) || '1.0.0',
      minVersionCode: clampInt(body.minVersionCode ?? appConfig.minVersionCode, 1, 9999),
      forceUpdate: body.forceUpdate !== undefined ? Boolean(body.forceUpdate) : appConfig.forceUpdate,
      updateTitle: sanitizeText(body.updateTitle ?? appConfig.updateTitle, 80) || DEFAULT_APP_CONFIG.updateTitle,
      updateMessage: sanitizeText(body.updateMessage ?? appConfig.updateMessage, 280) || DEFAULT_APP_CONFIG.updateMessage,
      updateUrl: safeHttpUrl(body.updateUrl ?? appConfig.updateUrl) || DEFAULT_APP_CONFIG.updateUrl,
      maintenanceMode: body.maintenanceMode !== undefined ? Boolean(body.maintenanceMode) : appConfig.maintenanceMode,
      maintenanceMessage: sanitizeText(body.maintenanceMessage ?? appConfig.maintenanceMessage, 240) || DEFAULT_APP_CONFIG.maintenanceMessage,
      updatedAt: Date.now(),
    };
    persistAppConfig();
    res.json({ ok: true, appConfig });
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
        if (typeof msg.numericId === 'number') {
          const acc = users.find((u) => u.numericId === msg.numericId);
          if (acc?.banned) {
            sendJson(ws, { type: 'room:error', message: acc.banReason ? `حساب شما مسدود است: ${acc.banReason}` : 'حساب شما مسدود است.' });
            return;
          }
        }
        const arenaId = String(msg.arenaId || 'desert');
        const targetScore = Number(msg.targetScore || 5);
        const isPublic = msg.isPublic !== false;
        const rawProfile = (msg.profile as PlayerProfile) || {
          name: 'میزبان', skin: 'striker', ball: 'solar', trail: 'solar', goalFx: 'volcano',
        };
        const safeName = sanitizePlayerName(rawProfile.name);
        const profile: PlayerProfile = {
          name: safeName,
          skin: VALID_SKINS.has(String(rawProfile.skin)) ? String(rawProfile.skin) : 'striker',
          ball: VALID_BALLS.has(String(rawProfile.ball)) ? String(rawProfile.ball) : 'solar',
          trail: VALID_TRAILS.has(String(rawProfile.trail)) ? String(rawProfile.trail) : 'solar',
          goalFx: VALID_GOAL_FX.has(String(rawProfile.goalFx)) ? String(rawProfile.goalFx) : 'volcano',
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
        if (typeof msg.numericId === 'number') {
          const acc = users.find((u) => u.numericId === msg.numericId);
          if (acc?.banned) {
            sendJson(ws, { type: 'room:error', message: acc.banReason ? `حساب شما مسدود است: ${acc.banReason}` : 'حساب شما مسدود است.' });
            return;
          }
        }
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
          name: sanitizePlayerName(rawProfile.name),
          skin: VALID_SKINS.has(String(rawProfile.skin)) ? String(rawProfile.skin) : 'striker',
          ball: VALID_BALLS.has(String(rawProfile.ball)) ? String(rawProfile.ball) : 'solar',
          trail: VALID_TRAILS.has(String(rawProfile.trail)) ? String(rawProfile.trail) : 'solar',
          goalFx: VALID_GOAL_FX.has(String(rawProfile.goalFx)) ? String(rawProfile.goalFx) : 'volcano',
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
        service: 'atashmeydan-server',
        mode: 'api-only',
        endpoints: ['/api/health', '/api/app-status', '/api/config', '/api/auth/login', '/api/auth/register', '/api/tickets', '/api/leaderboard', '/api/rooms', '/ws'],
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
