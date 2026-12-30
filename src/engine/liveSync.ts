import type { LiveSyncPayload } from './types';

export interface LiveServerInfo {
  serverMode: boolean;
  port: number;
  urls: string[];
}

export async function probeLiveServer(): Promise<LiveServerInfo | null> {
  if (typeof window === 'undefined') return null;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1400);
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
      // ignore heartbeat or non-JSON
    }
  };
  es.onerror = () => onStatus?.(false);
  return () => {
    es.close();
  };
}
