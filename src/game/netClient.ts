export type NetRole = 'p1' | 'p2';

export interface NetProfile {
  name: string;
  skin: string;
  ball: string;
  trail: string;
  goalFx: string;
}

export interface NetLobbyState {
  code: string;
  arenaId: string;
  targetScore: number;
  isPublic?: boolean;
  roomName?: string;
  phase: 'lobby' | 'countdown' | 'playing' | 'goal' | 'gameover';
  players: { p1: NetProfile | null; p2: NetProfile | null };
  rematch: { p1: boolean; p2: boolean };
}

export interface NetStrikerData {
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  d: number;
  dc: number;
  f: number;
  fr: number;
  m: number;
  w: number;
  sp: number;
  cv: number;
  sc: number;
  sa: number;
  hf: number;
  sw: number;
}

export interface NetBallData {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  fire: number;
  hitter: NetRole | null;
}

export interface NetPowerUpData {
  id: number;
  type: string;
  x: number;
  z: number;
}

export interface NetStatePacket {
  type: 'room:state';
  phase: 'lobby' | 'countdown' | 'playing' | 'goal' | 'gameover';
  p1Score: number;
  p2Score: number;
  timeRemaining: number;
  isOvertime: boolean;
  countdownValue: number;
  rallyCount: number;
  slowMoTimer: number;
  lastScorer: NetRole | null;
  winner: NetRole | 'draw' | null;
  p1: NetStrikerData;
  p2: NetStrikerData;
  balls: NetBallData[];
  powerUps: NetPowerUpData[];
  events: Array<Record<string, unknown>>;
}

export interface NetworkInfo {
  ips: string[];
  port: number;
  wsPath: string;
  activeRooms: number;
  urls: string[];
}

export interface OpenRoomInfo {
  code: string;
  hostName: string;
  hostSkin?: string;
  roomName?: string;
  arenaId: string;
  targetScore: number;
  isPublic?: boolean;
  createdAt?: number;
}

export interface OpenRoomsResponse {
  open: OpenRoomInfo[];
  onlinePlayers: number;
  reachable: boolean;
}

export type LeaderboardSort = 'mmr' | 'wins' | 'survival' | 'speed';

export interface LeaderboardEntry {
  rank: number;
  playerId: string;
  name: string;
  mmr: number;
  league: string;
  wins: number;
  bestSurvival: number;
  fastestShotKmh: number;
  level: number;
  skin: string;
  updatedAt: number;
}

export interface LeaderboardResponse {
  sort: LeaderboardSort;
  totalPlayers: number;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  updatedAt: number;
}

export interface LeaderboardSubmitPayload {
  playerId: string;
  playerToken: string;
  name: string;
  skin: string;
  mmr: number;
  wins: number;
  bestSurvival: number;
  fastestShotKmh: number;
  level: number;
}

export interface ServerHealth {
  ok: boolean;
  service?: string;
  mode?: string;
  uptimeSec?: number;
  playersRanked: number;
  activeRooms: number;
  onlinePlayers?: number;
  latencyMs: number;
}

const VPS_SERVER_KEY = 'solar_striker_vps_url';
export const DEFAULT_IRAN_VPS_URL = 'http://62.60.146.244:37152';

function isNativeAppContext(): boolean {
  if (typeof window === 'undefined') return false;
  const { protocol, hostname, port } = window.location;
  if (protocol === 'capacitor:' || protocol === 'file:') return true;
  if (hostname === 'localhost' && !port) return true;
  return /;\s*wv\)/i.test(navigator.userAgent || '');
}

export function getSavedServerUrl(): string {
  try {
    return (window.localStorage.getItem(VPS_SERVER_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setSavedServerUrl(url: string): void {
  try {
    const clean = url.trim();
    if (!clean) {
      window.localStorage.removeItem(VPS_SERVER_KEY);
    } else {
      window.localStorage.setItem(VPS_SERVER_KEY, clean);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearSavedServerUrl(): void {
  try {
    window.localStorage.removeItem(VPS_SERVER_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function normalizeServerHttpBase(customAddress?: string): string {
  const explicit = (customAddress || '').trim();
  const raw = explicit || getSavedServerUrl();
  if (!raw) {
    if (typeof window === 'undefined') return DEFAULT_IRAN_VPS_URL;
    if (isNativeAppContext()) return DEFAULT_IRAN_VPS_URL;
    return window.location.origin;
  }
  if (/^https?:\/\//i.test(raw)) return raw.replace(/\/+$/, '');
  if (/^wss?:\/\//i.test(raw)) {
    return raw.replace(/^ws/i, 'http').replace(/\/ws\/?$/i, '').replace(/\/+$/, '');
  }
  // Bare IP like "192.168.43.1" or "192.168.43.1:3000"
  const hasPort = /:\d+$/.test(raw);
  return `http://${raw}${hasPort ? '' : ':3000'}`;
}

export function buildWsUrl(customAddress?: string): string {
  const base = normalizeServerHttpBase(customAddress);
  if (base.startsWith('https://')) return `${base.replace('https://', 'wss://')}/ws`;
  return `${base.replace('http://', 'ws://')}/ws`;
}

export async function checkServerHealth(customAddress?: string): Promise<ServerHealth | null> {
  const started = performance.now();
  try {
    const base = normalizeServerHttpBase(customAddress);
    const res = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<ServerHealth>;
    if (!data.ok) return null;
    return {
      ok: true,
      service: data.service,
      mode: data.mode,
      uptimeSec: data.uptimeSec,
      playersRanked: Number(data.playersRanked) || 0,
      activeRooms: Number(data.activeRooms) || 0,
      onlinePlayers: Number(data.onlinePlayers) || 0,
      latencyMs: Math.max(1, Math.round(performance.now() - started)),
    };
  } catch {
    return null;
  }
}

export async function fetchLeaderboard(
  sort: LeaderboardSort,
  playerId?: string,
  customAddress?: string,
): Promise<LeaderboardResponse | null> {
  try {
    const base = normalizeServerHttpBase(customAddress);
    const qs = new URLSearchParams({ sort, limit: '50' });
    if (playerId) qs.set('playerId', playerId);
    const res = await fetch(`${base}/api/leaderboard?${qs.toString()}`, {
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    return (await res.json()) as LeaderboardResponse;
  } catch {
    return null;
  }
}

export async function submitLeaderboardScore(
  payload: LeaderboardSubmitPayload,
  customAddress?: string,
): Promise<{ ok: boolean; rank?: number; totalPlayers?: number; error?: string }> {
  try {
    const base = normalizeServerHttpBase(customAddress);
    const res = await fetch(`${base}/api/leaderboard/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4500),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      rank?: number;
      totalPlayers?: number;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'خطا در ثبت رکورد در سرور.' };
    }
    return { ok: true, rank: data.rank, totalPlayers: data.totalPlayers };
  } catch {
    return { ok: false, error: 'ارتباط با سرور لیدربورد برقرار نشد.' };
  }
}

export async function fetchNetworkInfo(customAddress?: string): Promise<NetworkInfo | null> {
  try {
    const base = normalizeServerHttpBase(customAddress);
    const res = await fetch(`${base}/api/network-info`, { signal: AbortSignal.timeout(2800) });
    if (!res.ok) return null;
    return (await res.json()) as NetworkInfo;
  } catch {
    return null;
  }
}

export async function fetchOpenRooms(customAddress?: string): Promise<OpenRoomsResponse> {
  try {
    const base = normalizeServerHttpBase(customAddress);
    const res = await fetch(`${base}/api/rooms`, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return { open: [], onlinePlayers: 0, reachable: false };
    const data = (await res.json()) as { open?: OpenRoomInfo[]; onlinePlayers?: number };
    return {
      open: Array.isArray(data.open) ? data.open : [],
      onlinePlayers: Number(data.onlinePlayers) || 0,
      reachable: true,
    };
  } catch {
    return { open: [], onlinePlayers: 0, reachable: false };
  }
}

export interface NetClientCallbacks {
  onOpen?: () => void;
  onClose?: () => void;
  onJoined?: (info: {
    code: string;
    role: NetRole;
    arenaId: string;
    targetScore: number;
    isPublic?: boolean;
    roomName?: string;
  }) => void;
  onLobby?: (lobby: NetLobbyState) => void;
  onRoomsList?: (info: { open: OpenRoomInfo[]; onlinePlayers: number }) => void;
  onStart?: (info: { arenaId: string; targetScore: number }) => void;
  onState?: (packet: NetStatePacket) => void;
  onEmote?: (info: { role: NetRole; text: string }) => void;
  onPeerLeft?: (message: string) => void;
  onError?: (message: string) => void;
  onPing?: (ms: number) => void;
}

export class ArenaNetClient {
  private ws: WebSocket | null = null;
  private pingTimer: number | null = null;
  private callbacks: NetClientCallbacks;
  public role: NetRole | null = null;
  public roomCode = '';
  public serverAddress = '';

  constructor(callbacks: NetClientCallbacks) {
    this.callbacks = callbacks;
  }

  public setCallbacks(callbacks: NetClientCallbacks): void {
    this.callbacks = callbacks;
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public connect(customAddress?: string): Promise<void> {
    this.disconnect();
    this.serverAddress = (customAddress || '').trim();
    const url = buildWsUrl(this.serverAddress);

    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(url);
      this.ws = ws;

      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          ws.close();
          reject(new Error('اتصال به سرور برقرار نشد. IP یا اینترنت را بررسی کن.'));
        }
      }, 5000);

      ws.onopen = () => {
        window.clearTimeout(timeout);
        if (!settled) {
          settled = true;
          this.startPingLoop();
          this.callbacks.onOpen?.();
          resolve();
        }
      };

      ws.onerror = () => {
        window.clearTimeout(timeout);
        if (!settled) {
          settled = true;
          reject(new Error('خطا در اتصال به سرور هات‌اسپات/آنلاین.'));
        } else {
          this.callbacks.onError?.('ارتباط با سرور دچار مشکل شد.');
        }
      };

      ws.onclose = () => {
        window.clearTimeout(timeout);
        this.stopPingLoop();
        if (this.ws === ws) {
          this.ws = null;
          this.callbacks.onClose?.();
        }
      };

      ws.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        const type = String(msg.type || '');
        if (type === 'pong') {
          const sent = Number(msg.t);
          if (Number.isFinite(sent)) {
            this.callbacks.onPing?.(Math.max(1, Math.round(performance.now() - sent)));
          }
        } else if (type === 'room:joined') {
          this.role = msg.role as NetRole;
          this.roomCode = String(msg.code || '');
          this.callbacks.onJoined?.({
            code: this.roomCode,
            role: this.role,
            arenaId: String(msg.arenaId || 'desert'),
            targetScore: Number(msg.targetScore || 5),
            isPublic: msg.isPublic !== false,
            roomName: typeof msg.roomName === 'string' ? msg.roomName : '',
          });
        } else if (type === 'room:lobby') {
          this.callbacks.onLobby?.(msg as unknown as NetLobbyState);
        } else if (type === 'rooms:list') {
          this.callbacks.onRoomsList?.({
            open: Array.isArray(msg.open) ? (msg.open as OpenRoomInfo[]) : [],
            onlinePlayers: Number(msg.onlinePlayers) || 0,
          });
        } else if (type === 'room:start') {
          this.callbacks.onStart?.({
            arenaId: String(msg.arenaId || 'desert'),
            targetScore: Number(msg.targetScore || 5),
          });
        } else if (type === 'room:state') {
          this.callbacks.onState?.(msg as unknown as NetStatePacket);
        } else if (type === 'room:emote') {
          this.callbacks.onEmote?.({
            role: msg.role as NetRole,
            text: String(msg.text || ''),
          });
        } else if (type === 'room:peer-left') {
          this.callbacks.onPeerLeft?.(String(msg.message || 'حریف از اتاق خارج شد.'));
        } else if (type === 'room:error') {
          this.callbacks.onError?.(String(msg.message || 'خطای اتصال به اتاق.'));
        }
      };
    });
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    const sendPing = () => {
      this.send({ type: 'ping', t: performance.now() });
    };
    sendPing();
    this.pingTimer = window.setInterval(sendPing, 2000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private send(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // Ignore closed socket
    }
  }

  public createRoom(
    arenaId: string,
    targetScore: number,
    profile: NetProfile,
    options?: { isPublic?: boolean; roomName?: string },
  ): void {
    this.send({
      type: 'room:create',
      arenaId,
      targetScore,
      profile,
      isPublic: options?.isPublic !== false,
      roomName: (options?.roomName || '').trim().slice(0, 22),
    });
  }

  public requestRoomsList(): void {
    this.send({ type: 'rooms:list' });
  }

  public joinRoom(code: string, profile: NetProfile): void {
    this.send({ type: 'room:join', code: code.toUpperCase().trim(), profile });
  }

  public startMatch(): void {
    this.send({ type: 'room:start' });
  }

  public sendInput(x: number, z: number, dash?: boolean, superShot?: boolean): void {
    this.send({ type: 'room:input', x, z, dash: !!dash, superShot: !!superShot });
  }

  public sendEmote(text: string): void {
    this.send({ type: 'room:emote', text });
  }

  public requestRematch(): void {
    this.send({ type: 'room:rematch' });
  }

  public leaveRoom(): void {
    this.send({ type: 'room:leave' });
    this.role = null;
    this.roomCode = '';
  }

  public disconnect(): void {
    this.stopPingLoop();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.role = null;
    this.roomCode = '';
  }
}
