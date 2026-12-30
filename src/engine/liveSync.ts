import type { LiveSyncPayload } from './types';

export interface LiveServerInfo {
  serverMode: boolean;
  cloud?: boolean;
  port?: number;
  urls: string[];
}

export interface CloudPushResult {
  ok: boolean;
  viewers?: number;
  conflict?: boolean;
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => ROOM_ALPHABET[b % ROOM_ALPHABET.length]).join('');
}

export function generateHostToken(): string {
  const bytes = new Uint8Array(18);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

export async function probeLiveServer(): Promise<LiveServerInfo | null> {
  if (typeof window === 'undefined') return null;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    const res = await fetch('/api/info', { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = (await res.json()) as LiveServerInfo;
    if (data && data.serverMode) return data;
    return null;
  } catch {
    return null;
  }
}

// ---------------- Legacy Local Wi-Fi LAN Sync ----------------
export async function pushLiveState(payload: LiveSyncPayload): Promise<boolean> {
  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchLiveState(): Promise<LiveSyncPayload | null> {
  try {
    const res = await fetch('/api/state', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as LiveSyncPayload | null;
    return data && data.tournament ? data : null;
  } catch {
    return null;
  }
}

export function subscribeLiveEvents(
  onPayload: (payload: LiveSyncPayload) => void,
  onStatus?: (connected: boolean) => void,
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return () => {};
  const es = new EventSource('/api/events');
  es.onopen = () => onStatus?.(true);
  es.onmessage = (event) => {
    try {
      const parsed = JSON.parse(event.data) as LiveSyncPayload;
      if (parsed && parsed.tournament) {
        onPayload(parsed);
      }
    } catch {
      // ignore heartbeat
    }
  };
  es.onerror = () => onStatus?.(false);
  return () => {
    es.close();
  };
}

// ---------------- Cloudflare Durable Objects Cloud Rooms ----------------
export async function pushCloudRoomState(
  code: string,
  hostToken: string,
  payload: LiveSyncPayload,
): Promise<CloudPushResult> {
  const cleanCode = normalizeRoomCode(code);
  if (!cleanCode) return { ok: false };
  try {
    const res = await fetch(`/api/rooms/${encodeURIComponent(cleanCode)}/state`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Host-Token': hostToken,
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 403) return { ok: false, conflict: true };
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as { ok: boolean; viewers?: number };
    return { ok: Boolean(data.ok), viewers: data.viewers };
  } catch {
    return { ok: false };
  }
}

export async function fetchCloudRoomState(
  code: string,
): Promise<{ payload: LiveSyncPayload; viewers?: number } | null> {
  const cleanCode = normalizeRoomCode(code);
  if (!cleanCode) return null;
  try {
    const res = await fetch(`/api/rooms/${encodeURIComponent(cleanCode)}/state`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { exists?: boolean; payload?: LiveSyncPayload; viewers?: number };
    if (data && data.exists && data.payload && data.payload.tournament) {
      return { payload: data.payload, viewers: data.viewers };
    }
    return null;
  } catch {
    return null;
  }
}

export function subscribeCloudRoom(
  code: string,
  onPayload: (payload: LiveSyncPayload) => void,
  onStatus?: (connected: boolean) => void,
  onViewers?: (count: number) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const cleanCode = normalizeRoomCode(code);
  if (!cleanCode) return () => {};

  let disposed = false;
  let ws: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let attempt = 0;
  let wsConnected = false;

  const doHttpFetch = () => {
    fetchCloudRoomState(cleanCode).then((res) => {
      if (disposed || !res) return;
      onPayload(res.payload);
      if (typeof res.viewers === 'number') onViewers?.(res.viewers);
    });
  };

  // Immediate initial state load over HTTP so screen renders instantly
  doHttpFetch();

  const connectWs = () => {
    if (disposed || typeof WebSocket === 'undefined') return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/rooms/${encodeURIComponent(cleanCode)}/ws`;

    try {
      ws = new WebSocket(wsUrl);
    } catch {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      if (disposed) {
        ws?.close();
        return;
      }
      wsConnected = true;
      attempt = 0;
      onStatus?.(true);
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      pingTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send('ping');
          } catch {
            // ignore
          }
        }
      }, 25000);
    };

    ws.onmessage = (event) => {
      if (disposed || event.data === 'pong') return;
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          payload?: LiveSyncPayload;
          viewers?: number;
          count?: number;
        };
        if (msg.type === 'state' && msg.payload && msg.payload.tournament) {
          onPayload(msg.payload);
          if (typeof msg.viewers === 'number') onViewers?.(msg.viewers);
        } else if (msg.type === 'viewers' && typeof msg.count === 'number') {
          onViewers?.(msg.count);
        }
      } catch {
        // ignore malformed message
      }
    };

    ws.onclose = () => {
      wsConnected = false;
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (!disposed) {
        onStatus?.(false);
        scheduleReconnect();
      }
    };

    ws.onerror = () => {
      wsConnected = false;
    };
  };

  const scheduleReconnect = () => {
    if (disposed) return;
    // Start gentle HTTP fallback polling while WebSocket is down (for older Smart TVs)
    if (!pollTimer) {
      pollTimer = setInterval(() => {
        if (!wsConnected) doHttpFetch();
      }, 4000);
    }
    const delay = Math.min(15000, 1000 * Math.pow(1.6, attempt++));
    reconnectTimer = setTimeout(connectWs, delay);
  };

  connectWs();

  return () => {
    disposed = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (pingTimer) clearInterval(pingTimer);
    if (pollTimer) clearInterval(pollTimer);
    try {
      ws?.close();
    } catch {
      // ignore
    }
  };
}
