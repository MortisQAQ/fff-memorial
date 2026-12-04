// Each open tab has a connection. The room groups tabs by their shared visit ID.
const endpoint = 'wss://fff-garden-presence.yukariyukaro.workers.dev/presence';
const storageKey = 'fff-garden.current-visit';
const lease = 3 * 60_000;
const heartbeat = 20_000;
const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function visitIdentity(fallback) {
  function renew() {
    try {
      const record = JSON.parse(localStorage.getItem(storageKey));
      const visitor = record?.expires > Date.now() && validId.test(record.id) ? record.id : fallback;
      localStorage.setItem(storageKey, JSON.stringify({ id: visitor, expires: Date.now() + lease }));
      return visitor;
    } catch {
      return fallback;
    }
  }
  if (navigator.locks) {
    try { return await navigator.locks.request(storageKey, renew); }
    catch { /* Some storage policies also disable Web Locks. */ }
  }
  return renew();
}

export function watchVisitors(render) {
  let visitor = crypto.randomUUID();
  let socket = null;
  let pending = false;
  let active = true;
  let generation = 0;
  let retryTimer = 0;
  let attempts = 0;
  let lastReply = 0;
  let lastRoster = '';

  function show(ids) {
    const unique = [...new Set([visitor, ...ids])].sort();
    const signature = unique.join(',');
    if (signature === lastRoster) return;
    lastRoster = signature;
    render(unique);
  }

  function disconnect() {
    generation++;
    pending = false;
    clearTimeout(retryTimer);
    const previous = socket;
    socket = null;
    if (previous) previous.close();
    show([]);
  }

  function retry() {
    if (!active || !navigator.onLine) return;
    clearTimeout(retryTimer);
    const delay = Math.min(30_000, 750 * 2 ** Math.min(attempts++, 6));
    retryTimer = setTimeout(connect, delay * (0.8 + Math.random() * 0.4));
  }

  async function connect() {
    if (pending || socket || !active || !navigator.onLine) return;
    pending = true;
    const ticket = ++generation;
    const id = await visitIdentity(visitor);
    if (!active || ticket !== generation) return;
    pending = false;
    visitor = id;
    show([]);
    let connection;
    try { connection = new WebSocket(endpoint + '?visitor=' + visitor); }
    catch { retry(); return; }
    socket = connection;
    lastReply = Date.now();
    connection.onmessage = ({ data }) => {
      if (socket !== connection || typeof data !== 'string') return;
      if (data === 'pong') { lastReply = Date.now(); return; }
      try {
        const { visitors } = JSON.parse(data);
        if (!Array.isArray(visitors) || !visitors.includes(visitor) || !visitors.every(id => validId.test(id))) return;
        attempts = 0;
        lastReply = Date.now();
        show(visitors);
      } catch { /* Keep the last confirmed roster until the connection times out. */ }
    };
    connection.onclose = () => {
      if (socket !== connection) return;
      socket = null;
      show([]);
      retry();
    };
  }

  async function maintain() {
    if (!active || !navigator.onLine) return;
    if (!socket) { connect(); return; }
    const connection = socket;
    const renewed = await visitIdentity(visitor);
    if (socket !== connection) return;
    if (renewed !== visitor || Date.now() - lastReply > 75_000) {
      visitor = renewed;
      disconnect();
      connect();
    } else if (connection.readyState === WebSocket.OPEN) {
      connection.send('ping');
    }
  }

  show([]);
  connect();
  const timer = setInterval(maintain, heartbeat);
  const pause = () => { active = false; disconnect(); };
  const resume = () => { active = true; connect(); };
  const foreground = () => { if (!document.hidden) maintain(); };
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', resume);
  window.addEventListener('offline', disconnect);
  window.addEventListener('online', connect);
  document.addEventListener('visibilitychange', foreground);
  return () => {
    pause();
    clearInterval(timer);
    window.removeEventListener('pagehide', pause);
    window.removeEventListener('pageshow', resume);
    window.removeEventListener('offline', disconnect);
    window.removeEventListener('online', connect);
    document.removeEventListener('visibilitychange', foreground);
  };
}
