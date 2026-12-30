import { DurableObject } from "cloudflare:workers";

const ROOM_CODE_RE = /^[A-Z0-9]{4,12}$/;
const ROOM_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_PAYLOAD_BYTES = 512 * 1024; // 512 KB max per room snapshot

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export class PokerRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          host_token TEXT NOT NULL,
          payload TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        )
      `);
    });
  }

  getStoredRow() {
    const rows = this.ctx.storage.sql
      .exec("SELECT host_token, payload, updated_at FROM room_state WHERE id = 1")
      .toArray();
    return rows.length > 0 ? rows[0] : null;
  }

  getViewerCount() {
    return this.ctx.getWebSockets().length;
  }

  broadcast(message) {
    const text = typeof message === "string" ? message : JSON.stringify(message);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(text);
      } catch {
        // Ignore stale sockets; runtime will fire close/error.
      }
    }
  }

  broadcastViewers() {
    this.broadcast({ type: "viewers", count: this.getViewerCount() });
  }

  async fetch(request) {
    const url = new URL(request.url);
    const subpath = url.pathname;

    if (subpath === "/ws" && request.method === "GET") {
      if (request.headers.get("Upgrade") !== "websocket") {
        return jsonResponse({ error: "Expected WebSocket upgrade" }, 426);
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      // Accept with Hibernation API so idle Smart TVs/phones consume minimal compute
      this.ctx.acceptWebSocket(server);

      const row = this.getStoredRow();
      const count = this.getViewerCount();
      try {
        if (row) {
          server.send(
            JSON.stringify({
              type: "state",
              payload: JSON.parse(row.payload),
              updatedAt: row.updated_at,
              viewers: count,
            }),
          );
        } else {
          server.send(JSON.stringify({ type: "viewers", count }));
        }
      } catch {
        // ignore send errors on immediate disconnect
      }
      this.broadcastViewers();
      return new Response(null, { status: 101, webSocket: client });
    }

    if (subpath === "/state" && request.method === "GET") {
      const row = this.getStoredRow();
      if (!row) {
        return jsonResponse({ exists: false, payload: null, viewers: this.getViewerCount() }, 404);
      }
      return jsonResponse({
        exists: true,
        payload: JSON.parse(row.payload),
        updatedAt: row.updated_at,
        viewers: this.getViewerCount(),
      });
    }

    if (subpath === "/state" && request.method === "POST") {
      const hostToken = (request.headers.get("X-Host-Token") || "").trim();
      if (!hostToken || hostToken.length < 8 || hostToken.length > 128) {
        return jsonResponse({ ok: false, error: "Missing or invalid X-Host-Token" }, 400);
      }

      const rawText = await request.text();
      if (rawText.length > MAX_PAYLOAD_BYTES) {
        return jsonResponse({ ok: false, error: "Payload too large" }, 413);
      }

      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return jsonResponse({ ok: false, error: "Invalid JSON" }, 400);
      }

      const existing = this.getStoredRow();
      if (existing && existing.host_token !== hostToken) {
        return jsonResponse({ ok: false, error: "Room is claimed by another host" }, 403);
      }

      const now = Date.now();
      const serialized = JSON.stringify(parsed);

      // Persist synchronously in SQLite first
      this.ctx.storage.sql.exec(
        `INSERT INTO room_state (id, host_token, payload, updated_at)
         VALUES (1, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           host_token = excluded.host_token,
           payload = excluded.payload,
           updated_at = excluded.updated_at`,
        hostToken,
        serialized,
        now,
      );

      // Schedule automatic cleanup after 24 hours of inactivity
      await this.ctx.storage.setAlarm(now + ROOM_TTL_MS);

      const viewers = this.getViewerCount();
      this.broadcast({
        type: "state",
        payload: parsed,
        updatedAt: now,
        viewers,
      });

      return jsonResponse({ ok: true, updatedAt: now, viewers });
    }

    return jsonResponse({ error: "Not found" }, 404);
  }

  async webSocketMessage(ws, message) {
    if (message === "ping") {
      try {
        ws.send("pong");
      } catch {
        // ignore
      }
    }
  }

  async webSocketClose(ws, code, reason) {
    try {
      ws.close(code, reason);
    } catch {
      // ignore if already closed
    }
    this.broadcastViewers();
  }

  async webSocketError() {
    this.broadcastViewers();
  }

  async alarm() {
    const row = this.getStoredRow();
    if (!row) return;
    if (Date.now() - row.updated_at >= ROOM_TTL_MS - 1000) {
      this.ctx.storage.sql.exec("DELETE FROM room_state WHERE id = 1");
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === "/api/info" && request.method === "GET") {
      return jsonResponse({
        serverMode: true,
        cloud: true,
        urls: [url.origin],
      });
    }

    const match = pathname.match(/^\/api\/rooms\/([A-Za-z0-9]+)\/(ws|state)$/);
    if (match) {
      const code = match[1].toUpperCase();
      const action = match[2];
      if (!ROOM_CODE_RE.test(code)) {
        return jsonResponse({ ok: false, error: "Invalid room code" }, 400);
      }
      const stub = env.POKER_ROOMS.getByName(code);
      const forwardUrl = new URL(request.url);
      forwardUrl.pathname = `/${action}`;
      const forwardReq = new Request(forwardUrl.toString(), request);
      return stub.fetch(forwardReq);
    }

    if (pathname.startsWith("/api/")) {
      return jsonResponse({ ok: false, error: "API route not found" }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
