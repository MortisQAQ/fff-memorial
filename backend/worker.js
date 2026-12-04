const gardenOrigin = 'https://mortisqaq.github.io';
const visitorPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const leaseMs = 90_000;
const maxVisitors = 256;
const maxSockets = 512;

function isLoopback(host) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(host);
}

function acceptsOrigin(origin, host) {
  if (origin === gardenOrigin) return true;
  // A local Pages preview may connect to the local Wrangler runtime only.
  if (!isLoopback(host)) return false;
  try {
    const preview = new URL(origin);
    return ['http:', 'https:'].includes(preview.protocol) && isLoopback(preview.hostname);
  } catch {
    return false;
  }
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/presence') return new Response(null, { status: 404 });
    if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response(null, { status: 426 });
    }
    if (!acceptsOrigin(request.headers.get('Origin'), url.hostname)) return new Response(null, { status: 403 });
    if (!visitorPattern.test(url.searchParams.get('visitor') || '')) return new Response(null, { status: 400 });
    const room = env.PRESENCE.get(env.PRESENCE.idFromName('garden'));
    return room.fetch(request);
  }
};

export class GardenPresence {
  constructor(ctx) {
    this.ctx = ctx;
    // Cloudflare can answer heartbeats and timestamp them while the room hibernates.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  liveSockets() {
    return this.ctx.getWebSockets().filter(socket =>
      socket.readyState === WebSocket.OPEN && !socket.deserializeAttachment().ended
    );
  }

  visitors(sockets) {
    return new Set(sockets.map(socket => socket.deserializeAttachment().visitor));
  }

  sendRoster(recipients, visitors) {
    const payload = JSON.stringify({ visitors: [...visitors].sort() });
    for (const socket of recipients) {
      try { socket.send(payload); }
      catch { /* A concurrent disconnect also produces a close/error event. */ }
    }
  }

  async fetch(request) {
    const visitor = new URL(request.url).searchParams.get('visitor');
    const sockets = this.liveSockets();
    const visitors = this.visitors(sockets);
    const alreadyPresent = visitors.has(visitor);
    if (sockets.length >= maxSockets || (!alreadyPresent && visitors.size >= maxVisitors)) {
      return new Response(null, { status: 503, headers: { 'Retry-After': '30' } });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ visitor, connectedAt: Date.now() });
    visitors.add(visitor);
    this.sendRoster(alreadyPresent ? [server] : [...sockets, server], visitors);
    if (sockets.length === 0) await this.ctx.storage.setAlarm(Date.now() + leaseMs);
    return new Response(null, { status: 101, webSocket: client });
  }

  end(socket, code) {
    const entry = socket.deserializeAttachment();
    if (!entry || entry.ended) return false;
    socket.serializeAttachment({ ...entry, ended: true });
    try { socket.close(code, ''); }
    catch { /* The peer may already have closed the transport. */ }
    return true;
  }

  leave(socket, code) {
    const visitor = socket.deserializeAttachment()?.visitor;
    if (!this.end(socket, code)) return;
    const sockets = this.liveSockets();
    const visitors = this.visitors(sockets);
    if (!visitors.has(visitor)) this.sendRoster(sockets, visitors);
  }

  webSocketClose(socket) { this.leave(socket, 1000); }
  webSocketError(socket) { this.leave(socket, 1011); }
  webSocketMessage(socket) {
    // The runtime consumes 'ping' before invoking this handler.
    this.leave(socket, 1008);
  }

  async alarm() {
    const now = Date.now();
    const live = [];
    const expiredVisitors = new Set();
    let nextExpiry = Infinity;
    for (const socket of this.liveSockets()) {
      const entry = socket.deserializeAttachment();
      const seen = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? entry.connectedAt;
      const expires = seen + leaseMs;
      if (now < expires) {
        live.push(socket);
        nextExpiry = Math.min(nextExpiry, expires);
      } else {
        this.end(socket, 1001);
        expiredVisitors.add(entry.visitor);
      }
    }
    if (expiredVisitors.size) {
      const visitors = this.visitors(live);
      if ([...expiredVisitors].some(id => !visitors.has(id))) this.sendRoster(live, visitors);
    }
    // Leaving a room empty stops its alarm chain. New arrivals start it again.
    if (live.length) await this.ctx.storage.setAlarm(nextExpiry);
  }
}
